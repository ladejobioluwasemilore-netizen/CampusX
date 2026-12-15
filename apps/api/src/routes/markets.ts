import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { quoteRegulatedTrade, calculateOutcomeOdds } from '@campusx/shared';

export const marketsRouter = Router();
const wrap = (fn: RequestHandler): RequestHandler => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

marketsRouter.get('/categories', wrap(async (_req, res) => {
  const q = await pool.query(
    `SELECT id, slug, name, description, icon, image_url, display_order
     FROM public.categories WHERE status = 'ACTIVE' ORDER BY display_order ASC`
  );
  res.json({ categories: q.rows });
}));

marketsRouter.get('/colleges', wrap(async (_req, res) => {
  const q = await pool.query(
    `SELECT c.id, c.code, c.name, u.code AS university_code
     FROM public.colleges c
     JOIN public.universities u ON u.id = c.university_id
     WHERE c.is_active = true
     ORDER BY c.code ASC`
  );
  res.json({ colleges: q.rows });
}));

marketsRouter.get('/ticker/recent', wrap(async (_req, res) => {
  const q = await pool.query(
    `SELECT t.id, t.market_id, m.title AS market_title, m.college_code,
            o.code AS outcome_code, o.label AS outcome_label,
            t.side, t.total_kobo, t.shares, t.created_at
     FROM public.trades t
     JOIN public.markets m ON m.id = t.market_id
     JOIN public.market_outcomes o ON o.id = t.outcome_id
     WHERE m.status <> 'DRAFT'
     ORDER BY t.created_at DESC
     LIMIT 20`
  );
  res.json({
    ticker: q.rows.map((r) => ({
      id: r.id,
      marketId: r.market_id,
      marketTitle: r.market_title,
      collegeCode: r.college_code || 'Campus',
      outcomeCode: r.outcome_code,
      outcomeLabel: r.outcome_label,
      side: r.side,
      amountNgn: Math.round(Number(r.total_kobo || 0) / 100),
      shares: Number(r.shares || 0),
      createdAt: r.created_at,
    })),
  });
}));

marketsRouter.get('/', wrap(async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : null;
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : null;

  const conditions: string[] = [`m.status <> 'DRAFT'`];
  const params: unknown[] = [];

  if (category && category.toLowerCase() !== 'all') {
    params.push(category.toLowerCase());
    conditions.push(`lower(m.category_slug) = $${params.length}`);
  }
  if (status) {
    params.push(status.toUpperCase());
    conditions.push(`m.status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(m.title ILIKE $${params.length} OR m.description ILIKE $${params.length})`);
  }

  const sql = `
    SELECT m.id, m.title, m.description, m.category_slug, m.market_type, m.status,
           m.liquidity_b, m.fee_bps, m.settlement_value_kobo, m.total_volume_kobo,
           m.opens_at, m.closes_at, m.resolution_deadline, m.resolved_at, m.resolution_criteria,
           m.resolution_source, m.metadata, m.image_url, m.created_at,
           mr.resolution_action, mr.official_source_url, mr.evidence_notes,
           mr.status AS resolution_status, mr.proposed_at, mr.settled_at,
           win_o.label AS winning_outcome_label, win_o.code AS winning_outcome_code,
           COALESCE(
             (SELECT json_agg(mph.new_price ORDER BY mph.recorded_at ASC)
              FROM public.market_price_history mph
              JOIN public.market_outcomes mo0 ON mo0.id = mph.outcome_id
              WHERE mph.market_id = m.id AND mo0.outcome_index = 0),
             '[]'::json
           ) AS history,
           COALESCE(
             json_agg(
               json_build_object(
                 'id', mo.id,
                 'outcomeIndex', mo.outcome_index,
                 'code', mo.code,
                 'label', mo.label,
                 'imageUrl', mo.image_url,
                 'isWinner', mo.is_winner,
                 'price', mp.price,
                 'probability', mp.probability,
                 'decimalOdds', mp.decimal_odds
               ) ORDER BY mo.outcome_index ASC
             ) FILTER (WHERE mo.id IS NOT NULL),
             '[]'::json
           ) AS outcomes
    FROM public.markets m
    LEFT JOIN public.market_outcomes mo ON mo.market_id = m.id
    LEFT JOIN public.market_prices mp ON mp.outcome_id = mo.id
    LEFT JOIN public.market_resolutions mr ON mr.market_id = m.id
    LEFT JOIN public.market_outcomes win_o ON win_o.id = mr.proposed_outcome_id
    WHERE ${conditions.join(' AND ')}
    GROUP BY m.id, mr.resolution_action, mr.official_source_url, mr.evidence_notes, mr.status, mr.proposed_at, mr.settled_at, win_o.label, win_o.code
    ORDER BY m.closes_at ASC
  `;

  const q = await pool.query(sql, params);
  res.json({ markets: q.rows });
}));

marketsRouter.get('/:id', wrap(async (req, res) => {
  const q = await pool.query(
    `SELECT m.*,
            COALESCE(
              json_agg(
                json_build_object(
                  'id', mo.id,
                  'outcomeIndex', mo.outcome_index,
                  'code', mo.code,
                  'label', mo.label,
                  'imageUrl', mo.image_url,
                  'netShares', mo.net_shares,
                  'isWinner', mo.is_winner,
                  'price', mp.price,
                  'probability', mp.probability,
                  'decimalOdds', mp.decimal_odds
                ) ORDER BY mo.outcome_index ASC
              ) FILTER (WHERE mo.id IS NOT NULL),
              '[]'::json
            ) AS outcomes
     FROM public.markets m
     LEFT JOIN public.market_outcomes mo ON mo.market_id = m.id
     LEFT JOIN public.market_prices mp ON mp.outcome_id = mo.id
     WHERE m.id = $1
     GROUP BY m.id`,
    [req.params.id]
  );

  if (!q.rowCount) {
    res.status(404).json({ error: 'Market not found' });
    return;
  }
  res.json({ market: q.rows[0] });
}));

marketsRouter.get('/:id/history', wrap(async (req, res) => {
  const range = typeof req.query.range === 'string' ? req.query.range : '1M';
  let intervalClause = '';
  if (range === '1D') intervalClause = `AND recorded_at >= now() - interval '1 day'`;
  else if (range === '1W') intervalClause = `AND recorded_at >= now() - interval '7 days'`;
  else if (range === '1M') intervalClause = `AND recorded_at >= now() - interval '30 days'`;
  else if (range === '3M') intervalClause = `AND recorded_at >= now() - interval '90 days'`;

  const q = await pool.query(
    `SELECT mph.id, mph.outcome_id, mo.code, mo.label, mph.prev_price, mph.new_price,
            mph.prev_probability, mph.new_probability, mph.recorded_at
     FROM public.market_price_history mph
     JOIN public.market_outcomes mo ON mo.id = mph.outcome_id
     WHERE mph.market_id = $1 ${intervalClause}
     ORDER BY mph.recorded_at ASC
     LIMIT 500`,
    [req.params.id]
  );
  res.json({ history: q.rows });
}));

marketsRouter.post('/:id/quote', wrap(async (req, res) => {
  const schema = z.object({
    outcomeId: z.string().uuid(),
    side: z.enum(['BUY', 'SELL']),
    shares: z.number().positive().max(100_000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quote parameters' });
    return;
  }

  const mRes = await pool.query<{
    id: string;
    liquidity_b: string;
    fee_bps: number;
    settlement_value_kobo: string;
    pool_collected_kobo: string;
    max_exposure_kobo: string;
    status: string;
  }>(
    `SELECT id, liquidity_b, fee_bps, settlement_value_kobo, pool_collected_kobo, max_exposure_kobo, status
     FROM public.markets WHERE id = $1`,
    [req.params.id]
  );

  if (!mRes.rowCount) {
    res.status(404).json({ error: 'Market not found' });
    return;
  }

  const oRes = await pool.query<{ id: string; outcome_index: number; net_shares: string; initial_q: string }>(
    `SELECT id, outcome_index, net_shares, initial_q
     FROM public.market_outcomes WHERE market_id = $1 ORDER BY outcome_index ASC`,
    [req.params.id]
  );

  const targetIdx = oRes.rows.findIndex((o) => o.id === parsed.data.outcomeId);
  if (targetIdx === -1) {
    res.status(404).json({ error: 'Outcome not found in this market' });
    return;
  }

  const quantities = oRes.rows.map((o) => o.net_shares);
  const initialQuantities = oRes.rows.map((o) => o.initial_q);
  const market = mRes.rows[0];
  const rawSettlement = Number(market.settlement_value_kobo);
  const settlementValueKobo = rawSettlement <= 100 ? 10000 : rawSettlement;
  const quote = quoteRegulatedTrade({
    quantities,
    initialQuantities,
    b: market.liquidity_b,
    outcomeIndex: targetIdx,
    shares: parsed.data.shares,
    side: parsed.data.side,
    baseFeeBps: market.fee_bps,
    poolCollectedKobo: Number(market.pool_collected_kobo || 0),
    maxExposureKobo: Number(market.max_exposure_kobo || 1_000_000),
    settlementValueKobo,
  });

  res.json({
    quote: {
      ...quote,
      oddsAfter: quote.pricesAfter.map((p) => calculateOutcomeOdds(p, settlementValueKobo)),
    },
    disclaimer: 'Market prices represent market-implied probabilities, not guaranteed predictions.',
  });
}));

marketsRouter.get('/:id/trades', wrap(async (req, res) => {
  const q = await pool.query(
    `SELECT t.id, t.side, t.shares, t.net_amount_kobo, t.price_after, t.created_at,
            mo.label AS outcome_label, mo.code AS outcome_code,
            COALESCE('@' || NULLIF(p.username, ''), split_part(p.full_name, ' ', 1), 'Member') AS user_handle
     FROM public.trades t
     JOIN public.market_outcomes mo ON mo.id = t.outcome_id
     LEFT JOIN public.profiles p ON p.id = t.user_id
     WHERE t.market_id = $1
     ORDER BY t.created_at DESC
     LIMIT 25`,
    [req.params.id]
  );
  res.json({ trades: q.rows });
}));

marketsRouter.get('/:id/comments', wrap(async (req, res) => {
  const q = await pool.query(
    `SELECT mc.id, mc.market_id, mc.user_id, mc.body, mc.created_at,
            COALESCE('@' || NULLIF(p.username, ''), split_part(p.full_name, ' ', 1), 'Member') AS user_handle,
            p.campus AS college
     FROM public.market_comments mc
     LEFT JOIN public.profiles p ON p.id = mc.user_id
     WHERE mc.market_id = $1
     ORDER BY mc.created_at DESC
     LIMIT 50`,
    [req.params.id]
  );
  res.json({ comments: q.rows });
}));

marketsRouter.post('/:id/comments', requireAuth, wrap(async (req, res) => {
  const body = String((req.body as any)?.body || '').trim();
  if (body.length < 2 || body.length > 300) {
    res.status(400).json({ error: 'Comment must be 2 to 300 characters.' });
    return;
  }
  const ins = await pool.query(
    `INSERT INTO public.market_comments (market_id, user_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, market_id, user_id, body, created_at`,
    [req.params.id, req.user!.id, body]
  );
  res.status(201).json({ comment: ins.rows[0] });
}));

marketsRouter.delete('/:id/comments/:commentId', requireAuth, wrap(async (req, res) => {
  if (req.user!.isAdmin) {
    await pool.query(`DELETE FROM public.market_comments WHERE id = $1 AND market_id = $2`, [req.params.commentId, req.params.id]);
  } else {
    await pool.query(`DELETE FROM public.market_comments WHERE id = $1 AND market_id = $2 AND user_id = $3`, [req.params.commentId, req.params.id, req.user!.id]);
  }
  res.json({ ok: true });
}));
