import type { PoolClient } from 'pg';
import { postLedgerEntry } from './ledger.js';
import { postCreatorWalletEntry } from './creatorWallet.js';
import { sendSettlementEmail } from './email.js';
import { sendUserPushNotification } from './webPush.js';

/**
 * Execute idempotent settlement for an approved market resolution.
 * - RESOLVE: winning shares receive `settlement_value_kobo` (₦1 = 100 kobo) per share; losing positions close at 0.
 * - CANCEL_VOID: all open positions receive a full refund of `total_cost_kobo`.
 */
export async function executeMarketSettlement(params: {
  client: PoolClient;
  marketId: string;
  approverId: string;
}): Promise<{ settledPositions: number; totalPayoutKobo: number }> {
  const { client, marketId, approverId } = params;

  const mRes = await client.query<{
    id: string;
    title: string;
    status: string;
    settlement_value_kobo: string;
  }>(`SELECT id, title, status, settlement_value_kobo FROM public.markets WHERE id = $1 FOR UPDATE`, [marketId]);
  if (!mRes.rowCount) throw new Error('Market not found');

  const market = mRes.rows[0];
  if (market.status === 'RESOLVED' || market.status === 'CANCELLED') {
    throw new Error('Market has already been settled');
  }

  const rRes = await client.query<{
    id: string;
    proposed_outcome_id: string | null;
    resolution_action: 'RESOLVE' | 'CANCEL_VOID';
    proposed_by: string;
    status: string;
  }>(`SELECT * FROM public.market_resolutions WHERE market_id = $1 FOR UPDATE`, [marketId]);

  if (!rRes.rowCount) throw new Error('No pending resolution proposal found for this market');
  const resolution = rRes.rows[0];
  if (resolution.status === 'SETTLED') throw new Error('Resolution already settled');

  const rawSettlement = Number(market.settlement_value_kobo);
  const settlementValueKobo = rawSettlement <= 100 ? 10000 : rawSettlement;
  const positionsRes = await client.query<{
    id: string;
    user_id: string;
    outcome_id: string;
    shares: string;
    total_cost_kobo: string;
    referral_funded_kobo: string;
  }>(
    `SELECT id, user_id, outcome_id, shares, total_cost_kobo, COALESCE(referral_funded_kobo, 0) AS referral_funded_kobo
     FROM public.market_positions
     WHERE market_id = $1 AND status = 'OPEN' AND shares > 0
     FOR UPDATE`,
    [marketId]
  );

  let settledPositions = 0;
  let totalPayoutKobo = 0;

  for (const pos of positionsRes.rows) {
    const idempKey = `settle:${marketId}:${pos.id}`;
    let payoutKobo = 0;
    let referralClawbackKobo = 0;
    let settlementType: 'WIN_PAYOUT' | 'VOID_REFUND' = 'WIN_PAYOUT';
    const refFundedKobo = Math.max(0, Math.round(Number(pos.referral_funded_kobo || 0)));

    if (resolution.resolution_action === 'CANCEL_VOID') {
      payoutKobo = Number(pos.total_cost_kobo);
      settlementType = 'VOID_REFUND';
    } else if (pos.outcome_id === resolution.proposed_outcome_id) {
      const grossWinKobo = Math.floor(Number(pos.shares) * settlementValueKobo);
      referralClawbackKobo = Math.min(grossWinKobo, refFundedKobo);
      payoutKobo = Math.max(0, grossWinKobo - referralClawbackKobo);
      settlementType = 'WIN_PAYOUT';
    }

    // Insert idempotent settlement record
    const ins = await client.query(
      `INSERT INTO public.settlements (market_id, user_id, position_id, payout_kobo, settlement_type, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (market_id, position_id) DO NOTHING
       RETURNING id`,
      [marketId, pos.user_id, pos.id, payoutKobo, settlementType, idempKey]
    );
    if (!ins.rowCount) continue;

    if (payoutKobo > 0) {
      await postLedgerEntry({
        client,
        userId: pos.user_id,
        entryType: settlementType === 'VOID_REFUND' ? 'REFUND_CREDIT' : 'SETTLEMENT_CREDIT',
        direction: 'CREDIT',
        amountKobo: payoutKobo,
        reference: idempKey,
        marketId,
        idempotencyKey: `ledger:${idempKey}`,
        metadata: { settlementType, positionId: pos.id, referralClawbackKobo },
      });
      if (settlementType === 'VOID_REFUND' && refFundedKobo > 0) {
        await client.query(
          `UPDATE public.wallets SET referral_points_kobo = COALESCE(referral_points_kobo, 0) + $1 WHERE user_id = $2`,
          [refFundedKobo, pos.user_id]
        );
      }
      totalPayoutKobo += payoutKobo;
    }
    if (referralClawbackKobo > 0) {
      await postCreatorWalletEntry({
        client,
        sourceType: 'TRADE_LOSS',
        direction: 'CREDIT',
        amountKobo: referralClawbackKobo,
        reference: idempKey,
        marketId,
        userId: pos.user_id,
        idempotencyKey: `cw_ref_clawback:${marketId}:${pos.id}`,
        metadata: { positionId: pos.id, referralClawback: true },
      });
    } else if (payoutKobo === 0 && resolution.resolution_action === 'RESOLVE' && Number(pos.total_cost_kobo) > 0) {
      await postCreatorWalletEntry({
        client,
        sourceType: 'TRADE_LOSS',
        direction: 'CREDIT',
        amountKobo: Math.round(Number(pos.total_cost_kobo)),
        reference: idempKey,
        marketId,
        userId: pos.user_id,
        idempotencyKey: `cw_loss:${marketId}:${pos.id}`,
        metadata: { positionId: pos.id, outcomeId: pos.outcome_id },
      });
    }

    const realizedPnl = payoutKobo - Number(pos.total_cost_kobo);
    await client.query(
      `UPDATE public.market_positions
       SET status = $1, realized_pnl_kobo = realized_pnl_kobo + $2, updated_at = now()
       WHERE id = $3`,
      [settlementType === 'VOID_REFUND' ? 'REFUNDED' : 'SETTLED', realizedPnl, pos.id]
    );

    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type, related_market_id)
       VALUES ($1, $2, $3, 'SETTLEMENT', $4)`,
      [
        pos.user_id,
        settlementType === 'VOID_REFUND' ? 'Market Cancelled — Refund Issued' : 'Market Settled',
        payoutKobo > 0
          ? `${market.title}: ₦${(payoutKobo / 100).toFixed(2)} credited to your wallet.`
          : `${market.title} has been settled.`,
        marketId,
      ]
    );

    const uProf = await client.query<{ email: string; full_name: string }>(
      `SELECT email, full_name FROM public.profiles WHERE id = $1 LIMIT 1`,
      [pos.user_id]
    ).catch(() => ({ rowCount: 0, rows: [] as Array<{ email: string; full_name: string }> }));
    if (uProf.rows[0]?.email) {
      void sendSettlementEmail({
        userId: pos.user_id,
        to: uProf.rows[0].email,
        fullName: uProf.rows[0].full_name || 'Member',
        marketTitle: market.title,
        settlementType: settlementType === 'VOID_REFUND' ? 'VOID_REFUND' : (payoutKobo > 0 ? 'WIN_PAYOUT' : 'LOSS'),
        payoutKobo,
      });
    }
    if (payoutKobo > 0) {
      const ngn = Math.round(payoutKobo / 100).toLocaleString('en-NG');
      void sendUserPushNotification([pos.user_id], {
        title: settlementType === 'VOID_REFUND' ? `Market Voided · ₦${ngn} Refunded` : `You Won! · +₦${ngn}`,
        body: `${market.title} settled — ₦${ngn} credited to your CampusX wallet.`,
        tag: `settle-${marketId}-${pos.user_id}`,
        url: '/?page=positions',
      });
    }

    settledPositions++;
  }

  if (resolution.resolution_action === 'RESOLVE' && resolution.proposed_outcome_id) {
    await client.query(
      `UPDATE public.market_outcomes SET is_winner = (id = $1) WHERE market_id = $2`,
      [resolution.proposed_outcome_id, marketId]
    );
  }

  await client.query(
    `UPDATE public.markets SET status = $1, resolved_at = now(), updated_at = now() WHERE id = $2`,
    [resolution.resolution_action === 'CANCEL_VOID' ? 'CANCELLED' : 'RESOLVED', marketId]
  );

  await client.query(
    `UPDATE public.market_resolutions
     SET status = 'SETTLED', approved_by = $1, approved_at = now(), settled_at = now()
     WHERE id = $2`,
    [approverId, resolution.id]
  );

  return { settledPositions, totalPayoutKobo };
}
