import type { PoolClient } from 'pg';
import { computeAmmExposureKobo } from '@campusx/shared';

export type RiskBand = 'GREEN' | 'AMBER' | 'RED';

export interface RiskEvaluation {
  allowed: boolean;
  band: RiskBand;
  reason?: string;
  maxGrossLiabilityKobo: number;
  maxAmmNetDeficitKobo: number;
  utilizationPct: number;
}

/**
 * Evaluate whether a proposed trade or market state remains within configured risk limits.
 * Checks:
 * 1. Per-trade user limit
 * 2. User 24h trading velocity limit
 * 3. Per-market maximum exposure cap
 * 4. Global platform approved risk capital
 */
export async function evaluateTradeRisk(params: {
  client: PoolClient;
  userId: string;
  marketId: string;
  tradeCostKobo: number;
  projectedNetShares: (number | string)[];
  initialQuantities: (number | string)[];
  projectedPoolCollectedKobo: number;
  marketMaxExposureKobo: number;
  settlementValueKobo: number;
}): Promise<RiskEvaluation> {
  const {
    client,
    userId,
    marketId,
    tradeCostKobo,
    projectedNetShares,
    initialQuantities,
    projectedPoolCollectedKobo,
    marketMaxExposureKobo,
    settlementValueKobo,
  } = params;

  const limitsRes = await client.query<{
    approved_risk_capital_kobo: string;
    amber_threshold_pct: string;
    red_threshold_pct: string;
    max_user_trade_kobo: string;
    max_user_daily_kobo: string;
  }>(`SELECT * FROM public.risk_limits WHERE scope = 'GLOBAL' LIMIT 1`);

  const limits = limitsRes.rows[0] ?? {
    approved_risk_capital_kobo: '500000000',
    amber_threshold_pct: '70',
    red_threshold_pct: '90',
    max_user_trade_kobo: '10000000',
    max_user_daily_kobo: '50000000',
  };

  const maxSingleTrade = Number(limits.max_user_trade_kobo);
  if (tradeCostKobo > maxSingleTrade) {
    return {
      allowed: false,
      band: 'RED',
      reason: `Trade exceeds single-order limit of ₦${(maxSingleTrade / 100).toLocaleString()}`,
      maxGrossLiabilityKobo: 0,
      maxAmmNetDeficitKobo: 0,
      utilizationPct: 100,
    };
  }

  // User 24h volume check (enforces both global risk limit and per-user daily_trade_limit_kobo)
  const [dailyRes, profileLimitRes] = await Promise.all([
    client.query<{ vol: string }>(
      `SELECT COALESCE(SUM(net_amount_kobo), 0) AS vol FROM public.trades
       WHERE user_id = $1 AND created_at >= now() - interval '24 hours'`,
      [userId]
    ),
    client.query<{ daily_trade_limit_kobo: string }>(
      `SELECT daily_trade_limit_kobo FROM public.profiles WHERE id = $1`,
      [userId]
    ),
  ]);
  const dailyVol = Number(dailyRes.rows[0].vol) + tradeCostKobo;
  const userDailyLimit = profileLimitRes.rowCount ? Number(profileLimitRes.rows[0].daily_trade_limit_kobo) : Number(limits.max_user_daily_kobo);
  const maxDaily = Math.min(Number(limits.max_user_daily_kobo), userDailyLimit);
  if (dailyVol > maxDaily) {
    return {
      allowed: false,
      band: 'RED',
      reason: `24-hour trading limit of ₦${(maxDaily / 100).toLocaleString()} exceeded`,
      maxGrossLiabilityKobo: 0,
      maxAmmNetDeficitKobo: 0,
      utilizationPct: 100,
    };
  }

  const { maxGrossLiabilityKobo, maxAmmNetDeficitKobo } = computeAmmExposureKobo({
    netShares: projectedNetShares,
    initialQuantities,
    poolCollectedKobo: projectedPoolCollectedKobo,
    settlementValueKobo,
  });

  const approvedCapital = Number(limits.approved_risk_capital_kobo);
  const effectiveCap = Math.min(marketMaxExposureKobo, approvedCapital);
  const utilizationPct = effectiveCap > 0 ? Number(((maxAmmNetDeficitKobo / effectiveCap) * 100).toFixed(2)) : 100;

  if (maxAmmNetDeficitKobo > effectiveCap) {
    return {
      allowed: false,
      band: 'RED',
      reason: 'Market exposure limit reached. Only balancing trades are permitted right now.',
      maxGrossLiabilityKobo,
      maxAmmNetDeficitKobo,
      utilizationPct,
    };
  }

  let band: RiskBand = 'GREEN';
  if (utilizationPct >= Number(limits.red_threshold_pct)) band = 'RED';
  else if (utilizationPct >= Number(limits.amber_threshold_pct)) band = 'AMBER';

  // Record snapshot for Risk Dashboard
  await client.query(
    `INSERT INTO public.risk_snapshots
      (market_id, max_liability_kobo, amm_net_deficit_kobo, available_capital_kobo, utilization_pct, status_band)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [marketId, maxGrossLiabilityKobo, maxAmmNetDeficitKobo, effectiveCap, utilizationPct, band]
  );

  if (maxAmmNetDeficitKobo > effectiveCap) {
    // Auto-suspend market to protect platform capital
    await client.query(
      `UPDATE public.markets SET status = 'SUSPENDED', suspension_reason = 'Auto-halted: exposure limit reached', updated_at = now()
       WHERE id = $1 AND status = 'OPEN'`,
      [marketId]
    );
    return {
      allowed: false,
      band: 'RED',
      reason: 'Market exposure limit reached; trading paused pending risk review',
      maxGrossLiabilityKobo,
      maxAmmNetDeficitKobo,
      utilizationPct,
    };
  }

  return {
    allowed: true,
    band,
    maxGrossLiabilityKobo,
    maxAmmNetDeficitKobo,
    utilizationPct,
  };
}
