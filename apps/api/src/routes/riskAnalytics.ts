import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const riskRouter = Router();
riskRouter.use(requireAuth, requireAdmin('MANAGE_RISK'));

riskRouter.get(
  '/snapshots',
  asyncHandler(async (_req, res) => {
    const r = await pool.query(
      `SELECT rs.*, m.title AS market_title, m.status AS market_status
       FROM public.risk_snapshots rs
       LEFT JOIN public.markets m ON m.id = rs.market_id
       ORDER BY rs.created_at DESC
       LIMIT 50`
    );
    res.json({ snapshots: r.rows });
  })
);

riskRouter.get(
  '/limits',
  asyncHandler(async (_req, res) => {
    const r = await pool.query(`SELECT * FROM public.risk_limits ORDER BY updated_at DESC`);
    res.json({ limits: r.rows });
  })
);

const limitSchema = z.object({
  scope: z.enum(['GLOBAL', 'DEFAULT_MARKET']).default('GLOBAL'),
  approvedRiskCapitalKobo: z.number().int().positive().default(500_000_000),
  maxUserTradeKobo: z.number().int().positive(),
  maxUserDailyKobo: z.number().int().positive(),
  amberThresholdPct: z.number().min(10).max(99).default(70),
  redThresholdPct: z.number().min(20).max(100).default(90),
});

riskRouter.post(
  '/limits',
  asyncHandler(async (req, res) => {
    const parsed = limitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid risk limit payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const r = await pool.query(
      `INSERT INTO public.risk_limits
         (scope, approved_risk_capital_kobo, amber_threshold_pct, red_threshold_pct, max_user_trade_kobo, max_user_daily_kobo, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())
       ON CONFLICT (scope) DO UPDATE SET
         approved_risk_capital_kobo = excluded.approved_risk_capital_kobo,
         amber_threshold_pct = excluded.amber_threshold_pct,
         red_threshold_pct = excluded.red_threshold_pct,
         max_user_trade_kobo = excluded.max_user_trade_kobo,
         max_user_daily_kobo = excluded.max_user_daily_kobo,
         updated_by = excluded.updated_by,
         updated_at = now()
       RETURNING *`,
      [d.scope, d.approvedRiskCapitalKobo, d.amberThresholdPct, d.redThresholdPct, d.maxUserTradeKobo, d.maxUserDailyKobo, req.user!.id]
    );
    res.status(201).json({ limit: r.rows[0] });
  })
);

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth, requireAdmin('MANAGE_FINANCE'));

analyticsRouter.get(
  '/summary',
  asyncHandler(async (_req, res) => {
    const [volumeRes, feesRes, depositsRes, withdrawalsRes, topMarketsRes] = await Promise.all([
      pool.query(`SELECT COALESCE(SUM(total_volume_kobo), 0)::bigint AS total_volume_kobo, COUNT(*)::int AS total_markets, COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open_markets FROM public.markets`),
      pool.query(`SELECT COALESCE(SUM(fee_kobo), 0)::bigint AS total_fees_kobo, COUNT(*)::int AS fee_events FROM public.trade_fees`),
      pool.query(`SELECT COALESCE(SUM(amount_kobo), 0)::bigint AS total_deposits_kobo, COUNT(*)::int AS deposit_count FROM public.deposits WHERE status = 'COMPLETED'`),
      pool.query(`SELECT COALESCE(SUM(amount_kobo), 0)::bigint AS total_withdrawals_kobo, COUNT(*)::int AS withdrawal_count FROM public.withdrawals WHERE status IN ('COMPLETED', 'APPROVED')`),
      pool.query(`SELECT id, title, total_volume_kobo, status FROM public.markets ORDER BY total_volume_kobo DESC LIMIT 10`),
    ]);

    res.json({
      volumeKobo: Number(volumeRes.rows[0].total_volume_kobo),
      totalMarkets: volumeRes.rows[0].total_markets,
      openMarkets: volumeRes.rows[0].open_markets,
      totalFeesKobo: Number(feesRes.rows[0].total_fees_kobo),
      depositsKobo: Number(depositsRes.rows[0].total_deposits_kobo),
      depositCount: depositsRes.rows[0].deposit_count,
      withdrawalsKobo: Number(withdrawalsRes.rows[0].total_withdrawals_kobo),
      withdrawalCount: withdrawalsRes.rows[0].withdrawal_count,
      topMarkets: topMarketsRes.rows,
    });
  })
);
