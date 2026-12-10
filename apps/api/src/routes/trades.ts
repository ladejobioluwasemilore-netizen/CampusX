import { Router } from 'express';
import { z } from 'zod';
import { withTransaction, pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { checkIdempotency, saveIdempotencyResponse } from '../middleware/idempotency.js';
import { quoteRegulatedTrade, calculateOutcomeOdds } from '@campusx/shared';
import { postLedgerEntry } from '../services/ledger.js';
import { postCreatorWalletEntry } from '../services/creatorWallet.js';
import { verifyUserWalletPin } from '../services/walletPin.js';
import { sendTradeConfirmationEmail } from '../services/email.js';
import { evaluateTradeRisk } from '../services/risk.js';
import { broadcastGlobalSync, broadcastMarketUpdate } from '../ws/liveMarkets.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const tradesRouter = Router();

const tradeSchema = z.object({
  marketId: z.string().uuid(),
  outcomeId: z.string().uuid(),
  side: z.enum(['BUY', 'SELL']),
  shares: z.number().positive().max(100_000),
  walletPin: z.string().regex(/^\d{4}$/).optional(),
  ticketGroup: z.string().max(64).optional(),
  maxCostKobo: z.number().int().positive().optional(),
  minProceedsKobo: z.number().int().nonnegative().optional(),
});

tradesRouter.post('/', requireAuth, checkIdempotency, async (req, res) => {
  const parsed = tradeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid trade request', details: parsed.error.flatten() });
    return;
  }

  const { marketId, outcomeId, side, shares, walletPin, ticketGroup, maxCostKobo, minProceedsKobo } = parsed.data;
  const userId = req.user!.id;
  if (req.user!.status === 'RESTRICTED') {
    res.status(403).json({ error: 'Trading is restricted on this account' });
    return;
  }
  if (req.user!.selfExcludedUntil && new Date(req.user!.selfExcludedUntil) > new Date()) {
    res.status(403).json({ error: `Account is self-excluded from trading until ${req.user!.selfExcludedUntil}` });
    return;
  }
  try {
    await verifyUserWalletPin(userId, walletPin);
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || 'Wallet PIN verification failed' });
    return;
  }
  const idempotencyHeader = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : null;
  const scopedIdempotency = idempotencyHeader ? `${userId}:${idempotencyHeader}` : null;

  try {
    const result = await withTransaction(async (client) => {
      // Lock market row
      const mRes = await client.query<{
        id: string;
        title: string;
        status: string;
        closes_at: string;
        liquidity_b: string;
        fee_bps: number;
        settlement_value_kobo: string;
        max_position_shares: string;
        max_exposure_kobo: string;
        pool_collected_kobo: string;
        total_volume_kobo: string;
      }>(`SELECT * FROM public.markets WHERE id = $1 FOR UPDATE`, [marketId]);

      if (!mRes.rowCount) throw Object.assign(new Error('Market not found'), { status: 404 });
      const market = mRes.rows[0];
      if (market.status !== 'OPEN') throw Object.assign(new Error(`Market is ${market.status} and not accepting trades`), { status: 400 });
      if (new Date(market.closes_at) <= new Date()) throw Object.assign(new Error('Market trading window has closed'), { status: 400 });

      // Lock all outcomes for this market in order
      const oRes = await client.query<{
        id: string;
        outcome_index: number;
        code: string;
        net_shares: string;
        initial_q: string;
      }>(
        `SELECT id, outcome_index, code, net_shares, initial_q
         FROM public.market_outcomes WHERE market_id = $1 ORDER BY outcome_index ASC FOR UPDATE`,
        [marketId]
      );

      const targetIdx = oRes.rows.findIndex((o) => o.id === outcomeId);
      if (targetIdx === -1) throw Object.assign(new Error('Outcome not found'), { status: 404 });

      const quantities = oRes.rows.map((o) => o.net_shares);
      const initialQuantities = oRes.rows.map((o) => o.initial_q);
      const rawSettlement = Number(market.settlement_value_kobo);
      const settlementValueKobo = rawSettlement <= 100 ? 10000 : rawSettlement;

      // Lock user's position row if exists
      const posRes = await client.query<{ id: string; shares: string; total_cost_kobo: string }>(
        `SELECT id, shares, total_cost_kobo FROM public.market_positions
         WHERE user_id = $1 AND market_id = $2 AND outcome_id = $3 FOR UPDATE`,
        [userId, marketId, outcomeId]
      );
      const currentShares = posRes.rowCount ? Number(posRes.rows[0].shares) : 0;
      const currentCostKobo = posRes.rowCount ? Number(posRes.rows[0].total_cost_kobo) : 0;

      if (side === 'SELL' && currentShares < shares) {
        throw Object.assign(new Error('Insufficient shares to sell'), { status: 400 });
      }
      if (side === 'SELL') {
        const maxEarlySellShares = Math.floor(currentShares * 0.6);
        if (maxEarlySellShares < 1 || shares > maxEarlySellShares) {
          throw Object.assign(
            new Error('Only a partial early exit is permitted before official market settlement.'),
            { status: 400 }
          );
        }
      }
      if (side === 'BUY' && currentShares + shares > Number(market.max_position_shares)) {
        throw Object.assign(new Error(`Exceeds maximum position limit of ${market.max_position_shares} shares`), { status: 400 });
      }

      const quote = quoteRegulatedTrade({
        quantities,
        initialQuantities,
        b: market.liquidity_b,
        outcomeIndex: targetIdx,
        shares,
        side,
        baseFeeBps: market.fee_bps,
        poolCollectedKobo: Number(market.pool_collected_kobo),
        maxExposureKobo: Number(market.max_exposure_kobo),
        settlementValueKobo,
      });

      if (quote.netKobo <= 0) {
        throw Object.assign(new Error('Trade amount is too small to settle (0 kobo)'), { status: 400 });
      }
      if (side === 'BUY' && maxCostKobo !== undefined && quote.netKobo > maxCostKobo) {
        throw Object.assign(new Error('Price moved beyond your maxCostKobo slippage limit'), { status: 409 });
      }
      if (side === 'SELL' && minProceedsKobo !== undefined && quote.netKobo < minProceedsKobo) {
        throw Object.assign(new Error('Price moved below your minProceedsKobo slippage limit'), { status: 409 });
      }

      const poolFeeBuffer = Math.floor(quote.feeKobo * 0.5);
      const projectedPool =
        side === 'BUY'
          ? Number(market.pool_collected_kobo) + quote.grossKobo + poolFeeBuffer
          : Math.max(0, Number(market.pool_collected_kobo) - quote.grossKobo + poolFeeBuffer);

      // Risk evaluation
      const riskEval = await evaluateTradeRisk({
        client,
        userId,
        marketId,
        tradeCostKobo: quote.netKobo,
        projectedNetShares: quote.newQuantities,
        initialQuantities,
        projectedPoolCollectedKobo: projectedPool,
        marketMaxExposureKobo: Number(market.max_exposure_kobo),
        settlementValueKobo,
      });

      if (!riskEval.allowed) {
        throw Object.assign(new Error(riskEval.reason || 'Trade rejected by risk engine'), { status: 400 });
      }

      const tradeRef = `trd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      let referralUsedKobo = 0;
      if (side === 'BUY') {
        const refPtsRes = await client.query<{ referral_points_kobo: string }>(
          `SELECT COALESCE(referral_points_kobo, 0) AS referral_points_kobo FROM public.wallets WHERE user_id = $1 FOR UPDATE`,
          [userId]
        );
        const availRefPts = Number(refPtsRes.rows[0]?.referral_points_kobo ?? 0);
        if (availRefPts > 0) {
          referralUsedKobo = Math.min(availRefPts, quote.netKobo);
          await client.query(
            `UPDATE public.wallets SET referral_points_kobo = GREATEST(0, COALESCE(referral_points_kobo, 0) - $1) WHERE user_id = $2`,
            [referralUsedKobo, userId]
          );
        }
      }

      // Execute double-entry wallet ledger movement
      const { balanceAfterKobo } = await postLedgerEntry({
        client,
        userId,
        entryType: side === 'BUY' ? 'TRADE_DEBIT' : 'TRADE_CREDIT',
        direction: side === 'BUY' ? 'DEBIT' : 'CREDIT',
        amountKobo: quote.netKobo,
        reference: tradeRef,
        marketId,
        idempotencyKey: scopedIdempotency ? `trade_ledger:${scopedIdempotency}` : null,
        metadata: { side, shares, grossKobo: quote.grossKobo, feeKobo: quote.feeKobo },
      });

      // Record trade
      const tradeInsert = await client.query<{ id: string }>(
        `INSERT INTO public.trades
          (user_id, market_id, outcome_id, side, shares, gross_amount_kobo, fee_kobo, net_amount_kobo, price_before, price_after, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          userId,
          marketId,
          outcomeId,
          side,
          shares,
          quote.grossKobo,
          quote.feeKobo,
          quote.netKobo,
          quote.pricesBefore[targetIdx],
          quote.pricesAfter[targetIdx],
          scopedIdempotency,
        ]
      );
      const tradeId = tradeInsert.rows[0].id;

      if (quote.feeKobo > 0) {
        await client.query(
          `INSERT INTO public.trade_fees (trade_id, market_id, user_id, fee_kobo, fee_bps)
           VALUES ($1, $2, $3, $4, $5)`,
          [tradeId, marketId, userId, quote.feeKobo, quote.regulatedFeeBps ?? market.fee_bps]
        );
        await postCreatorWalletEntry({
          client,
          sourceType: side === 'SELL' ? 'SELL_DEDUCTION' : 'TRADE_FEE',
          direction: 'CREDIT',
          amountKobo: quote.feeKobo,
          reference: tradeRef,
          marketId,
          tradeId,
          userId,
          idempotencyKey: `${side === 'SELL' ? 'cw_sell' : 'cw_fee'}:${tradeId}`,
          metadata: { side, shares, feeBps: quote.regulatedFeeBps ?? market.fee_bps },
        });
      }

      // Upsert position
      const nextShares = side === 'BUY' ? currentShares + shares : currentShares - shares;
      const nextCost =
        side === 'BUY'
          ? currentCostKobo + quote.netKobo
          : Math.max(0, Math.round(currentCostKobo * (nextShares / (currentShares || 1))));
      const avgEntry = nextShares > 0 ? nextCost / (nextShares * settlementValueKobo) : 0;

      await client.query(
        `INSERT INTO public.market_positions (user_id, market_id, outcome_id, shares, total_cost_kobo, avg_entry_price, status, ticket_group, referral_funded_kobo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (user_id, market_id, outcome_id)
         DO UPDATE SET shares = excluded.shares,
                       total_cost_kobo = excluded.total_cost_kobo,
                       avg_entry_price = excluded.avg_entry_price,
                       ticket_group = COALESCE(excluded.ticket_group, public.market_positions.ticket_group),
                       referral_funded_kobo = COALESCE(public.market_positions.referral_funded_kobo, 0) + excluded.referral_funded_kobo,
                       status = CASE WHEN excluded.shares = 0 THEN 'CLOSED' ELSE 'OPEN' END,
                       updated_at = now()`,
        [userId, marketId, outcomeId, nextShares, nextCost, avgEntry, nextShares === 0 ? 'CLOSED' : 'OPEN', ticketGroup ?? null, referralUsedKobo]
      );

      // Award ₦100 (10,000 kobo) non-withdrawable referral points to referrer on user's first BUY trade
      if (side === 'BUY') {
        const pendingRef = await client.query<{ id: string; referrer_id: string }>(
          `SELECT id, referrer_id FROM public.referrals WHERE referred_user_id = $1 AND status = 'PENDING' FOR UPDATE`,
          [userId]
        );
        if (pendingRef.rowCount) {
          const refRow = pendingRef.rows[0];
          const rewardKobo = 10000;
          await client.query(
            `UPDATE public.referrals SET status = 'REWARDED', reward_kobo = $1, qualified_at = now() WHERE id = $2`,
            [rewardKobo, refRow.id]
          );
          await postLedgerEntry({
            client,
            userId: refRow.referrer_id,
            entryType: 'ADMIN_ADJUSTMENT',
            direction: 'CREDIT',
            amountKobo: rewardKobo,
            reference: `ref:${refRow.id}`,
            idempotencyKey: `ref_bonus:${refRow.id}`,
            metadata: { referralBonus: true, referredUserId: userId, tradeId },
          });
          await client.query(
            `UPDATE public.wallets SET referral_points_kobo = COALESCE(referral_points_kobo, 0) + $1 WHERE user_id = $2`,
            [rewardKobo, refRow.referrer_id]
          );
          await client.query(
            `INSERT INTO public.notifications (user_id, title, message, type)
             VALUES ($1, 'Referral Bonus Earned: ₦100', 'Your referred friend just placed their first trade! ₦100 trading points have been added to your wallet.', 'SYSTEM')`,
            [refRow.referrer_id]
          );
        }
      }

      // Update outcome quantities, market_prices, and price history
      const updatedPricesPayload: Array<{ outcomeId: string; code: string; price: number; decimalOdds: number }> = [];
      for (let i = 0; i < oRes.rows.length; i++) {
        const o = oRes.rows[i];
        const newProb = quote.pricesAfter[i];
        const prevProb = quote.pricesBefore[i];
        const odds = calculateOutcomeOdds(newProb, settlementValueKobo);

        await client.query(`UPDATE public.market_outcomes SET net_shares = $1 WHERE id = $2`, [
          quote.newQuantities[i],
          o.id,
        ]);

        await client.query(
          `INSERT INTO public.market_prices (market_id, outcome_id, price, probability, decimal_odds, updated_at)
           VALUES ($1, $2, $3, $4, $5, now())
           ON CONFLICT (market_id, outcome_id)
           DO UPDATE SET price = excluded.price, probability = excluded.probability, decimal_odds = excluded.decimal_odds, updated_at = now()`,
          [marketId, o.id, newProb, newProb, odds.decimalOdds]
        );

        await client.query(
          `INSERT INTO public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability, trade_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [marketId, o.id, prevProb, newProb, prevProb, newProb, tradeId]
        );

        updatedPricesPayload.push({
          outcomeId: o.id,
          code: o.code,
          price: newProb,
          decimalOdds: odds.decimalOdds,
        });

        // Match & trigger open limit orders when live price crosses target_price
        const limitMatches = await client.query<{ id: string; user_id: string; side: string; shares: string; target_price: string }>(
          `SELECT id, user_id, side, shares, target_price
           FROM public.limit_orders
           WHERE market_id = $1 AND outcome_id = $2 AND status = 'OPEN'`,
          [marketId, o.id]
        ).catch(() => ({ rows: [] as Array<{ id: string; user_id: string; side: string; shares: string; target_price: string }> }));
        for (const lo of limitMatches.rows) {
          const tp = Number(lo.target_price);
          const triggered = (lo.side === 'BUY' && newProb <= tp) || (lo.side === 'SELL' && newProb >= tp);
          if (triggered) {
            await client.query(
              `UPDATE public.limit_orders SET status = 'FILLED', filled_trade_id = $1, updated_at = now() WHERE id = $2`,
              [tradeId, lo.id]
            ).catch(() => {});
            await client.query(
              `INSERT INTO public.notifications (user_id, title, message, type, related_market_id)
               VALUES ($1, $2, $3, 'TRADE', $4)`,
              [lo.user_id, `Limit Order Triggered: ${market.title}`, `${lo.side} ${Number(lo.shares)} ${o.code} @ ${(newProb * 100).toFixed(1)}% reached your target (${(tp * 100).toFixed(1)}%).`, marketId]
            ).catch(() => {});
          }
        }

        // Evaluate active price alerts for this outcome
        const newPct = newProb * 100;
        const alertMatches = await client.query<{ id: string; user_id: string; direction: string; target_pct: string }>(
          `SELECT id, user_id, direction, target_pct
           FROM public.price_alerts
           WHERE market_id = $1 AND active = true AND lower(outcome_label) = lower($2)`,
          [marketId, o.code]
        );
        for (const al of alertMatches.rows) {
          const tPct = Number(al.target_pct);
          const hit = (al.direction.toUpperCase() === 'ABOVE' && newPct >= tPct) ||
                      (al.direction.toUpperCase() === 'BELOW' && newPct <= tPct);
          if (hit) {
            await client.query(`UPDATE public.price_alerts SET active = false, triggered_at = now() WHERE id = $1`, [al.id]);
            await client.query(
              `INSERT INTO public.notifications (user_id, title, message, type, related_market_id)
               VALUES ($1, $2, $3, 'TRADE', $4)`,
              [al.user_id, `Price Alert: ${market.title}`, `${o.code} reached ${newPct.toFixed(1)}% (${al.direction} ${tPct}%)`, marketId]
            );
          }
        }
      }

      const nextVolume = Number(market.total_volume_kobo) + quote.netKobo;
      await client.query(
        `UPDATE public.markets SET total_volume_kobo = $1, pool_collected_kobo = $2, updated_at = now() WHERE id = $3`,
        [nextVolume, projectedPool, marketId]
      );

      return {
        tradeId,
        side,
        shares,
        grossKobo: quote.grossKobo,
        feeKobo: quote.feeKobo,
        netKobo: quote.netKobo,
        balanceAfterKobo,
        updatedPrices: updatedPricesPayload,
        totalVolumeKobo: nextVolume,
        marketTitle: market.title,
        outcomeLabel: oRes.rows[targetIdx]?.code || 'Outcome',
      };
    });

    if (req.user?.email) {
      void sendTradeConfirmationEmail({
        userId,
        to: req.user.email,
        fullName: req.user.fullName || 'Member',
        side,
        marketTitle: result.marketTitle,
        outcomeLabel: result.outcomeLabel,
        shares,
        netKobo: result.netKobo,
        balanceAfterKobo: result.balanceAfterKobo,
      });
    }

    broadcastMarketUpdate({
      marketId,
      prices: result.updatedPrices,
      totalVolumeKobo: result.totalVolumeKobo,
    });
    broadcastGlobalSync('USER_ACTIVITY', marketId);

    const responseBody = { ok: true, trade: result };
    await saveIdempotencyResponse(req, res, 201, responseBody);
    res.status(201).json(responseBody);
  } catch (err: any) {
    const status = err?.status || 500;
    res.status(status).json({ error: err?.message || 'Trade execution failed' });
  }
});

tradesRouter.get('/portfolio', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT p.id, p.market_id, m.title AS market_title, m.status AS market_status, m.category_slug,
            m.settlement_value_kobo, m.liquidity_b, m.fee_bps, m.pool_collected_kobo, m.max_exposure_kobo,
            p.outcome_id, mo.code AS outcome_code, mo.label AS outcome_label, mo.outcome_index,
            COALESCE(mo.is_winner, (mr.proposed_outcome_id = p.outcome_id AND m.status = 'RESOLVED')) AS is_winner,
            mr.official_source_url, p.ticket_group,
            p.shares, p.total_cost_kobo, p.avg_entry_price, p.realized_pnl_kobo, p.status AS position_status,
            mp.price AS current_price, mp.decimal_odds,
            ROUND(p.shares * mp.price * (CASE WHEN m.settlement_value_kobo <= 100 THEN 10000 ELSE m.settlement_value_kobo END)) AS current_value_kobo,
            ROUND(p.shares * (CASE WHEN m.settlement_value_kobo <= 100 THEN 10000 ELSE m.settlement_value_kobo END)) AS potential_settlement_kobo
     FROM public.market_positions p
     JOIN public.markets m ON m.id = p.market_id
     JOIN public.market_outcomes mo ON mo.id = p.outcome_id
     LEFT JOIN public.market_prices mp ON mp.outcome_id = p.outcome_id
     LEFT JOIN public.market_resolutions mr ON mr.market_id = m.id
     WHERE p.user_id = $1
     ORDER BY p.updated_at DESC`,
    [req.user!.id]
  );

  // Batch-load outcome quantities for open markets so we can compute exact LMSR cash-out values
  const openMarketIds = Array.from(
    new Set(q.rows.filter((r) => r.position_status === 'OPEN' && r.market_status === 'OPEN' && Number(r.shares) > 0).map((r) => r.market_id))
  );
  const outcomesByMarket = new Map<string, Array<{ id: string; outcome_index: number; net_shares: string; initial_q: string }>>();
  if (openMarketIds.length > 0) {
    const oq = await pool.query<{ market_id: string; id: string; outcome_index: number; net_shares: string; initial_q: string }>(
      `SELECT market_id, id, outcome_index, net_shares, initial_q
       FROM public.market_outcomes
       WHERE market_id = ANY($1::uuid[])
       ORDER BY outcome_index ASC`,
      [openMarketIds]
    );
    for (const o of oq.rows) {
      const list = outcomesByMarket.get(o.market_id) ?? [];
      list.push(o);
      outcomesByMarket.set(o.market_id, list);
    }
  }

  let totalInvestedKobo = 0;
  let currentValueKobo = 0;
  let totalCashoutKobo = 0;
  let realizedPnlKobo = 0;

  const enrichedPositions = q.rows.map((row) => {
    realizedPnlKobo += Number(row.realized_pnl_kobo || 0);
    const shares = Number(row.shares || 0);
    const costKobo = Number(row.total_cost_kobo || 0);
    const mtmKobo = Number(row.current_value_kobo || 0);
    let cashoutKobo = mtmKobo;
    let priceImpactBps = 0;

    if (row.position_status === 'OPEN') {
      totalInvestedKobo += costKobo;
      currentValueKobo += mtmKobo;

      if (row.market_status === 'OPEN' && shares > 0) {
        const mOutcomes = outcomesByMarket.get(row.market_id);
        const idx = mOutcomes ? mOutcomes.findIndex((o) => o.id === row.outcome_id) : -1;
        const sellableShares = Math.floor(shares * 0.6);
        if (mOutcomes && idx >= 0 && sellableShares >= 1) {
          try {
            const rawSettle = Number(row.settlement_value_kobo);
            const settlementValueKobo = rawSettle <= 100 ? 10000 : rawSettle;
            const exitQuote = quoteRegulatedTrade({
              quantities: mOutcomes.map((o) => o.net_shares),
              initialQuantities: mOutcomes.map((o) => o.initial_q),
              b: row.liquidity_b,
              outcomeIndex: idx,
              shares: sellableShares,
              side: 'SELL',
              baseFeeBps: Number(row.fee_bps || 200),
              poolCollectedKobo: Number(row.pool_collected_kobo || 0),
              maxExposureKobo: Number(row.max_exposure_kobo || 1_000_000),
              settlementValueKobo,
            });
            cashoutKobo = exitQuote.netKobo;
            priceImpactBps = exitQuote.priceImpactBps;
          } catch {
            cashoutKobo = mtmKobo;
          }
        } else if (sellableShares < 1) {
          cashoutKobo = 0;
        }
      }
      totalCashoutKobo += cashoutKobo;
    }

    const roiPct = costKobo > 0 ? Number((((mtmKobo - costKobo) / costKobo) * 100).toFixed(2)) : 0;
    return {
      ...row,
      cashout_kobo: cashoutKobo,
      price_impact_bps: priceImpactBps,
      roi_pct: roiPct,
    };
  });

  res.json({
    summary: {
      totalInvestedKobo,
      currentValueKobo,
      totalCashoutKobo,
      unrealizedPnlKobo: currentValueKobo - totalInvestedKobo,
      realizedPnlKobo,
      activePositionsCount: enrichedPositions.filter((r) => r.position_status === 'OPEN').length,
    },
    positions: enrichedPositions,
  });
}));

tradesRouter.delete('/portfolio/:id', requireAuth, asyncHandler(async (req, res) => {
  const posId = String(req.params.id || '');
  const q = await pool.query<{ id: string; status: string; market_status: string }>(
    `SELECT p.id, p.status, m.status AS market_status
     FROM public.market_positions p
     JOIN public.markets m ON m.id = p.market_id
     WHERE p.id = $1 AND p.user_id = $2`,
    [posId, req.user!.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Position not found' });
    return;
  }
  const row = q.rows[0];
  const isSettled =
    ['SETTLED', 'REFUNDED', 'CLOSED'].includes(row.status) ||
    ['RESOLVED', 'CANCELLED'].includes(row.market_status);
  if (!isSettled) {
    res.status(400).json({ error: 'Only settled or closed positions can be removed' });
    return;
  }
  await pool.query(`DELETE FROM public.market_positions WHERE id = $1 AND user_id = $2`, [posId, req.user!.id]);
  res.json({ ok: true });
}));

tradesRouter.get('/portfolio/history', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query<{
    id: string;
    side: string;
    net_amount_kobo: string;
    created_at: string;
  }>(
    `SELECT id, side, net_amount_kobo, created_at
     FROM public.trades
     WHERE user_id = $1
     ORDER BY created_at ASC
     LIMIT 200`,
    [req.user!.id]
  );
  let cumulativeNgn = 0;
  const points = q.rows.map((r) => {
    const amt = Number(r.net_amount_kobo || 0) / 100;
    cumulativeNgn += r.side === 'SELL' ? amt : -amt;
    return { t: r.created_at, valueNgn: Number(Math.max(0, cumulativeNgn).toFixed(2)) };
  });
  res.json({ points });
}));

tradesRouter.get('/limit-orders', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT lo.id, lo.market_id, m.title AS market_title, lo.outcome_id, mo.label AS outcome_label,
            lo.side, lo.shares, lo.target_price, lo.status, lo.created_at
     FROM public.limit_orders lo
     JOIN public.markets m ON m.id = lo.market_id
     JOIN public.market_outcomes mo ON mo.id = lo.outcome_id
     WHERE lo.user_id = $1
     ORDER BY lo.created_at DESC
     LIMIT 50`,
    [req.user!.id]
  );
  res.json({ orders: q.rows });
}));

tradesRouter.post('/limit-orders', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    marketId: z.string().uuid(),
    outcomeId: z.string().uuid(),
    side: z.enum(['BUY', 'SELL']),
    shares: z.number().positive().max(100_000),
    targetPrice: z.number().gt(0).lt(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid limit order parameters' });
    return;
  }
  const { marketId, outcomeId, side, shares, targetPrice } = parsed.data;
  const q = await pool.query(
    `INSERT INTO public.limit_orders (user_id, market_id, outcome_id, side, shares, target_price)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [req.user!.id, marketId, outcomeId, side, shares, targetPrice]
  );
  res.status(201).json({ ok: true, order: q.rows[0] });
}));

tradesRouter.delete('/limit-orders/:id', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `UPDATE public.limit_orders SET status = 'CANCELLED', updated_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'OPEN'
     RETURNING id`,
    [req.params.id, req.user!.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Open limit order not found' });
    return;
  }
  res.json({ ok: true });
}));
