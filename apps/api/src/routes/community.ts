import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { broadcastGlobalSync } from '../ws/liveMarkets.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { postLedgerEntry } from '../services/ledger.js';

export const communityRouter = Router();

communityRouter.get('/notifications', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT id, title, message, type, is_read, related_market_id, created_at
     FROM public.notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [req.user!.id]
  );
  res.json({ notifications: q.rows });
}));

communityRouter.patch('/notifications/:id/read', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(
    `UPDATE public.notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user!.id]
  );
  res.json({ ok: true });
}));

communityRouter.post('/notifications/read-all', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(`UPDATE public.notifications SET is_read = true WHERE user_id = $1`, [req.user!.id]);
  res.json({ ok: true });
}));

communityRouter.get('/watchlist', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT w.market_id, m.title, m.category_slug, m.status, m.closes_at
     FROM public.watchlists w
     JOIN public.markets m ON m.id = w.market_id
     WHERE w.user_id = $1 ORDER BY w.created_at DESC`,
    [req.user!.id]
  );
  res.json({ watchlist: q.rows });
}));

communityRouter.post('/watchlist/:marketId', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(
    `INSERT INTO public.watchlists (user_id, market_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [req.user!.id, req.params.marketId]
  );
  res.status(201).json({ ok: true });
}));

communityRouter.delete('/watchlist/:marketId', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(`DELETE FROM public.watchlists WHERE user_id = $1 AND market_id = $2`, [
    req.user!.id,
    req.params.marketId,
  ]);
  res.json({ ok: true });
}));

communityRouter.get('/suggestions', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT id, title, description, category_slug, suggested_outcomes, event_date, status, admin_notes, created_at
     FROM public.market_suggestions WHERE user_id = $1 ORDER BY created_at DESC`,
    [req.user!.id]
  );
  res.json({ suggestions: q.rows });
}));

communityRouter.post('/suggestions', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(8).max(180),
    description: z.string().trim().min(15).max(1500),
    categorySlug: z.string().min(2).max(60),
    suggestedOutcomes: z.array(z.string().min(1).max(60)).min(2).max(12).optional(),
    eventDate: z.string().datetime().optional(),
    additionalInfo: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid suggestion details', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const q = await pool.query(
    `INSERT INTO public.market_suggestions
      (user_id, title, description, category_slug, suggested_outcomes, event_date, additional_info, contact_email)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, status, created_at`,
    [
      req.user!.id,
      d.title,
      d.description,
      d.categorySlug,
      JSON.stringify(d.suggestedOutcomes ?? ['YES', 'NO']),
      d.eventDate ?? null,
      d.additionalInfo ?? null,
      req.user!.email,
    ]
  );
  broadcastGlobalSync('USER_ACTIVITY');
  res.status(201).json({ ok: true, suggestion: q.rows[0] });
}));

communityRouter.get('/announcements', asyncHandler(async (_req, res) => {
  const q = await pool.query(
    `SELECT id, title, body, priority, created_at FROM public.announcements WHERE is_published = true ORDER BY created_at DESC LIMIT 20`
  );
  res.json({ announcements: q.rows });
}));

communityRouter.get('/disputes', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT d.id, d.market_id, m.title AS market_title, d.reason, d.evidence_url, d.status, d.resolution_notes, d.created_at
     FROM public.disputes d
     LEFT JOIN public.markets m ON m.id = d.market_id
     WHERE d.user_id = $1 ORDER BY d.created_at DESC`,
    [req.user!.id]
  );
  res.json({ disputes: q.rows });
}));

communityRouter.post('/disputes', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    marketId: z.string().uuid(),
    reason: z.string().trim().min(10).max(1500),
    evidenceUrl: z.string().url().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid dispute payload', details: parsed.error.flatten() });
    return;
  }
  const q = await pool.query(
    `INSERT INTO public.disputes (market_id, user_id, reason, evidence_url)
     VALUES ($1, $2, $3, $4) RETURNING id, status, created_at`,
    [parsed.data.marketId, req.user!.id, parsed.data.reason, parsed.data.evidenceUrl ?? null]
  );
  broadcastGlobalSync('USER_ACTIVITY');
  res.status(201).json({ ok: true, dispute: q.rows[0] });
}));

communityRouter.get('/support', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT id, subject, category, message, status, admin_reply, created_at, updated_at
     FROM public.support_tickets WHERE user_id = $1 ORDER BY created_at DESC`,
    [req.user!.id]
  );
  res.json({ tickets: q.rows });
}));

communityRouter.post('/support', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    subject: z.string().trim().min(4).max(160),
    category: z.enum(['GENERAL', 'WALLET', 'TRADING', 'ACCOUNT', 'SECURITY']).default('GENERAL'),
    message: z.string().trim().min(10).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid support ticket', details: parsed.error.flatten() });
    return;
  }
  const q = await pool.query(
    `INSERT INTO public.support_tickets (user_id, subject, category, message)
     VALUES ($1, $2, $3, $4) RETURNING id, status, created_at`,
    [req.user!.id, parsed.data.subject, parsed.data.category, parsed.data.message]
  );
  broadcastGlobalSync('USER_ACTIVITY');
  res.status(201).json({ ok: true, ticket: q.rows[0] });
}));

// Community Posts & Event Stories
communityRouter.get('/posts', asyncHandler(async (_req, res) => {
  const q = await pool.query(
    `SELECT cp.*, p.full_name AS author_name, p.username AS author_username
     FROM public.community_posts cp
     JOIN public.profiles p ON p.id = cp.user_id
     WHERE cp.hidden = false
     ORDER BY cp.created_at DESC
     LIMIT 60`
  );
  res.json({ posts: q.rows });
}));

communityRouter.post('/posts', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    marketId: z.string().uuid().optional().nullable(),
    marketTitle: z.string().max(180).optional().nullable(),
    eventTitle: z.string().max(180).optional().nullable(),
    body: z.string().trim().min(2).max(2000),
    images: z.array(z.object({ name: z.string().optional(), data: z.string().max(2_000_000) })).max(4).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid community post', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const q = await pool.query(
    `INSERT INTO public.community_posts (user_id, market_id, market_title, event_title, body, images)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [req.user!.id, d.marketId ?? null, d.marketTitle ?? null, d.eventTitle ?? null, d.body, JSON.stringify(d.images ?? [])]
  );
  if (req.user!.isAdmin) {
    const snippet = d.body.length > 140 ? d.body.slice(0, 137) + '...' : d.body;
    await pool.query(
      `INSERT INTO public.notifications (user_id, title, message, type, related_market_id)
       SELECT id, $1, $2, 'ANNOUNCEMENT', $3
       FROM public.profiles WHERE status <> 'CLOSED'`,
      [d.marketTitle ? `New Post · ${d.marketTitle}` : 'New CampusX Admin Post', snippet, d.marketId ?? null]
    ).catch(() => {});
    broadcastGlobalSync('NOTIFICATION_PUSHED');
  }
  broadcastGlobalSync('COMMUNITY_POST');
  res.status(201).json({ post: q.rows[0] });
}));

communityRouter.get('/leaderboard', asyncHandler(async (_req, res) => {
  const q = await pool.query(
    `SELECT p.id, p.full_name AS name, p.username,
            COALESCE(p.streak_days, 0)::int AS streak_days,
            COALESCE(tr.trades_count, 0)::int AS trades_count,
            COALESCE(tr.volume_kobo, 0)::bigint AS volume_kobo,
            COALESCE(pos.positions_count, 0)::int AS positions_count,
            COALESCE(st.won_count, 0)::int AS won,
            COALESCE(st.payout_kobo, 0)::bigint AS payout_kobo,
            (COALESCE(st.payout_kobo, 0) - COALESCE(pos.settled_cost_kobo, 0))::bigint AS profit_kobo,
            COALESCE(pos.settled_count, 0)::int AS settled,
            CASE
              WHEN COALESCE(pos.settled_count, 0) > 0
              THEN ROUND((COALESCE(st.won_count, 0)::numeric / pos.settled_count) * 100)::int
              ELSE 0
            END AS hit_rate
     FROM public.profiles p
     LEFT JOIN (
       SELECT user_id, COUNT(*)::int AS trades_count, COALESCE(SUM(total_kobo), 0)::bigint AS volume_kobo
       FROM public.trades
       GROUP BY user_id
     ) tr ON tr.user_id = p.id
     LEFT JOIN (
       SELECT user_id,
              COUNT(*)::int AS positions_count,
              COUNT(*) FILTER (WHERE status = 'SETTLED')::int AS settled_count,
              COALESCE(SUM(total_cost_kobo) FILTER (WHERE status = 'SETTLED'), 0)::bigint AS settled_cost_kobo
       FROM public.market_positions
       GROUP BY user_id
     ) pos ON pos.user_id = p.id
     LEFT JOIN (
       SELECT user_id, COUNT(DISTINCT position_id)::int AS won_count,
              COALESCE(SUM(payout_kobo), 0)::bigint AS payout_kobo
       FROM public.settlements
       WHERE settlement_type = 'WIN_PAYOUT' AND payout_kobo > 0
       GROUP BY user_id
     ) st ON st.user_id = p.id
     WHERE p.status <> 'CLOSED'
     ORDER BY (COALESCE(st.payout_kobo, 0) - COALESCE(pos.settled_cost_kobo, 0)) DESC,
              (COALESCE(tr.trades_count, 0) + COALESCE(pos.positions_count, 0)) DESC,
              COALESCE(st.won_count, 0) DESC,
              p.created_at ASC
     LIMIT 15`
  );
  res.json({ leaderboard: q.rows });
}));

// Campus Event Calendar & Election Countdown Config
communityRouter.get('/events', asyncHandler(async (_req, res) => {
  const [eventsRes, cfgRes] = await Promise.all([
    pool.query(`SELECT * FROM public.campus_events ORDER BY event_date ASC LIMIT 100`),
    pool.query(`SELECT value FROM public.system_settings WHERE key = 'election_config' LIMIT 1`),
  ]);
  res.json({
    events: eventsRes.rows,
    electionConfig: cfgRes.rows[0]?.value ?? null,
  });
}));

communityRouter.post('/events', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user!.isAdmin) {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  const schema = z.object({
    title: z.string().trim().min(3).max(160),
    category: z.string().max(60).default('Campus'),
    college: z.string().max(60).default('Campus-wide'),
    eventDate: z.string(),
    description: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event payload' });
    return;
  }
  const d = parsed.data;
  const q = await pool.query(
    `INSERT INTO public.campus_events (title, category, college, event_date, description, created_by)
     VALUES ($1, $2, $3, $4::timestamptz, $5, $6) RETURNING *`,
    [d.title, d.category, d.college, d.eventDate, d.description ?? null, req.user!.id]
  );
  broadcastGlobalSync('EVENT_UPDATED');
  res.status(201).json({ event: q.rows[0] });
}));

communityRouter.delete('/events/:id', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user!.isAdmin) {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  await pool.query(`DELETE FROM public.campus_events WHERE id = $1`, [req.params.id]);
  broadcastGlobalSync('EVENT_UPDATED');
  res.json({ ok: true });
}));

communityRouter.patch('/posts/:id/hide', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user!.isAdmin) {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  await pool.query(`UPDATE public.community_posts SET hidden = true WHERE id = $1`, [req.params.id]);
  broadcastGlobalSync('COMMUNITY_POST');
  res.json({ ok: true });
}));

communityRouter.put('/election-config', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user!.isAdmin) {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  const schema = z.object({ electionAt: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid election date' });
    return;
  }
  await pool.query(
    `INSERT INTO public.system_settings (key, value, updated_by, updated_at)
     VALUES ('election_config', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [JSON.stringify({ electionAt: parsed.data.electionAt }), req.user!.id]
  );
  broadcastGlobalSync('EVENT_UPDATED');
  res.json({ ok: true, electionAt: parsed.data.electionAt });
}));

// Price Alerts
communityRouter.get('/price-alerts', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT pa.*, m.title AS market_title
     FROM public.price_alerts pa
     JOIN public.markets m ON m.id = pa.market_id
     WHERE pa.user_id = $1
     ORDER BY pa.created_at DESC`,
    [req.user!.id]
  );
  res.json({ alerts: q.rows });
}));

communityRouter.post('/price-alerts', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    marketId: z.string().uuid(),
    outcomeLabel: z.string().min(1).max(80),
    direction: z.enum(['ABOVE', 'BELOW', 'above', 'below']),
    targetPct: z.number().min(1).max(99),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid price alert' });
    return;
  }
  const d = parsed.data;
  const q = await pool.query(
    `INSERT INTO public.price_alerts (user_id, market_id, outcome_label, direction, target_pct)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.user!.id, d.marketId, d.outcomeLabel, d.direction.toUpperCase(), d.targetPct]
  );
  res.status(201).json({ alert: q.rows[0] });
}));

communityRouter.delete('/price-alerts/:id', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(`DELETE FROM public.price_alerts WHERE id = $1 AND user_id = $2`, [req.params.id, req.user!.id]);
  res.json({ ok: true });
}));

communityRouter.get('/referrals', requireAuth, asyncHandler(async (req, res) => {
  const [q, wRes, pRes, claimedRes] = await Promise.all([
    pool.query(
      `SELECT r.id, r.status, r.reward_kobo, r.created_at, r.qualified_at, p.full_name, p.username
       FROM public.referrals r
       JOIN public.profiles p ON p.id = r.referred_user_id
       WHERE r.referrer_id = $1
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [req.user!.id]
    ),
    pool.query<{ referral_points_kobo: string }>(
      `SELECT COALESCE(referral_points_kobo, 0) AS referral_points_kobo FROM public.wallets WHERE user_id = $1 LIMIT 1`,
      [req.user!.id]
    ).catch(() => ({ rows: [] as Array<{ referral_points_kobo: string }> })),
    pool.query<{ username: string | null }>(
      `SELECT username FROM public.profiles WHERE id = $1 LIMIT 1`,
      [req.user!.id]
    ),
    pool.query<{ id: string }>(
      `SELECT id FROM public.referrals WHERE referred_user_id = $1 LIMIT 1`,
      [req.user!.id]
    ),
  ]);
  res.json({
    referrals: q.rows,
    totalCount: q.rowCount || 0,
    totalRewardKobo: q.rows.reduce((s, r) => s + Number(r.reward_kobo || 0), 0),
    referralPointsKobo: Number(wRes.rows[0]?.referral_points_kobo ?? 0),
    myUsername: pRes.rows[0]?.username || null,
    myUserId: req.user!.id,
    hasClaimedReferral: (claimedRes.rowCount || 0) > 0,
  });
}));

communityRouter.post('/referrals/claim', requireAuth, asyncHandler(async (req, res) => {
  const rawCode = String(req.body?.code || '').trim().replace(/^@/, '');
  const code = rawCode.toLowerCase();
  if (!code) {
    res.status(400).json({ error: 'Referral code is required' });
    return;
  }
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawCode);
  let ambassadorCodeUsed: string | null = null;
  let refUser = await pool.query<{ id: string; username: string | null }>(
    isUuid
      ? `SELECT id, username FROM public.profiles WHERE (id = $1 OR lower(username) = $2) AND id <> $3 LIMIT 1`
      : `SELECT id, username FROM public.profiles WHERE lower(username) = $1 AND id <> $2 LIMIT 1`,
    isUuid ? [rawCode, code, req.user!.id] : [code, req.user!.id]
  );
  if (!refUser.rowCount) {
    const amb = await pool.query<{ code: string; owner_user_id: string | null }>(
      `SELECT code, owner_user_id FROM public.ambassador_codes WHERE lower(code) = $1 AND is_active = true LIMIT 1`,
      [code]
    ).catch(() => ({ rowCount: 0, rows: [] as Array<{ code: string; owner_user_id: string | null }> }));
    if (amb.rowCount && amb.rows[0].owner_user_id && amb.rows[0].owner_user_id !== req.user!.id) {
      ambassadorCodeUsed = amb.rows[0].code;
      refUser = await pool.query<{ id: string; username: string | null }>(
        `SELECT id, username FROM public.profiles WHERE id = $1 LIMIT 1`,
        [amb.rows[0].owner_user_id]
      );
    }
  }
  if (!refUser.rowCount) {
    res.status(404).json({ error: 'Referrer not found for that code or user ID' });
    return;
  }
  const referrerId = refUser.rows[0].id;
  const rewardKobo = 20000; // ₦200 non-withdrawable trading points for both referrer & referred user
  const client = await pool.connect();
  let newlyAwarded = false;
  try {
    await client.query('BEGIN');
    const ins = await client.query<{ id: string }>(
      `INSERT INTO public.referrals (referrer_id, referred_user_id, status, reward_kobo, qualified_at)
       VALUES ($1, $2, 'REWARDED', $3, now())
       ON CONFLICT (referred_user_id) DO NOTHING
       RETURNING id`,
      [referrerId, req.user!.id, rewardKobo]
    );
    if (ins.rowCount) {
      newlyAwarded = true;
      const refId = ins.rows[0].id;
      const { postLedgerEntry } = await import('../services/ledger.js');
      // Credit ₦200 trading points to referrer
      await postLedgerEntry({
        client,
        userId: referrerId,
        entryType: 'ADMIN_ADJUSTMENT',
        direction: 'CREDIT',
        amountKobo: rewardKobo,
        reference: `ref:${refId}:referrer`,
        idempotencyKey: `ref_instant_referrer:${refId}`,
        metadata: { referralBonus: true, referredUserId: req.user!.id },
      });
      await client.query(
        `UPDATE public.wallets SET referral_points_kobo = COALESCE(referral_points_kobo, 0) + $1 WHERE user_id = $2`,
        [rewardKobo, referrerId]
      );
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, type)
         VALUES ($1, 'Referral Bonus: ₦200', 'A friend signed up with your referral code! ₦200 trading points have been added to your wallet.', 'SYSTEM')`,
        [referrerId]
      );
      // Credit ₦200 trading points to referred user
      await postLedgerEntry({
        client,
        userId: req.user!.id,
        entryType: 'ADMIN_ADJUSTMENT',
        direction: 'CREDIT',
        amountKobo: rewardKobo,
        reference: `ref:${refId}:referred`,
        idempotencyKey: `ref_instant_referred:${refId}`,
        metadata: { referralBonus: true, referrerId },
      });
      await client.query(
        `UPDATE public.wallets SET referral_points_kobo = COALESCE(referral_points_kobo, 0) + $1 WHERE user_id = $2`,
        [rewardKobo, req.user!.id]
      );
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, type)
         VALUES ($1, 'Welcome Referral Bonus: ₦200', 'You received ₦200 trading points in your wallet from your referral code!', 'SYSTEM')`,
        [req.user!.id]
      );
    }
    await client.query(
      `UPDATE public.profiles SET referred_by = COALESCE(referred_by, $1), ambassador_code = COALESCE(ambassador_code, $3) WHERE id = $2`,
      [referrerId, req.user!.id, ambassadorCodeUsed]
    ).catch(() => {});
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  res.json({ ok: true, status: 'REWARDED', rewardKobo: newlyAwarded ? rewardKobo : 0 });
}));

const STREAK_REWARDS_NGN = [10, 15, 20, 25, 30, 40, 50];

communityRouter.get('/streak', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query<{ streak_days: number; last_checkin_date: string | null; today: string; yesterday: string }>(
    `SELECT COALESCE(streak_days, 0)::int AS streak_days,
            to_char(last_checkin_date, 'YYYY-MM-DD') AS last_checkin_date,
            to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today,
            to_char(CURRENT_DATE - 1, 'YYYY-MM-DD') AS yesterday
     FROM public.profiles WHERE id = $1 LIMIT 1`,
    [req.user!.id]
  );
  const row = q.rows[0];
  const checkedInToday = row?.last_checkin_date === row?.today;
  const activeStreak = checkedInToday || row?.last_checkin_date === row?.yesterday ? Number(row?.streak_days || 0) : 0;
  const nextDayIdx = Math.min(STREAK_REWARDS_NGN.length - 1, activeStreak);
  res.json({
    streakDays: activeStreak,
    checkedInToday,
    lastCheckinDate: row?.last_checkin_date || null,
    nextRewardNgn: STREAK_REWARDS_NGN[nextDayIdx],
    rewardsScheduleNgn: STREAK_REWARDS_NGN,
  });
}));

communityRouter.post('/streak/checkin', requireAuth, asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pRes = await client.query<{ streak_days: number; last_checkin_date: string | null; today: string; yesterday: string }>(
      `SELECT COALESCE(streak_days, 0)::int AS streak_days,
              to_char(last_checkin_date, 'YYYY-MM-DD') AS last_checkin_date,
              to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today,
              to_char(CURRENT_DATE - 1, 'YYYY-MM-DD') AS yesterday
       FROM public.profiles WHERE id = $1 FOR UPDATE`,
      [req.user!.id]
    );
    const row = pRes.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    if (row.last_checkin_date === row.today) {
      await client.query('ROLLBACK');
      res.json({ ok: true, alreadyCheckedIn: true, streakDays: row.streak_days, rewardNgn: 0 });
      return;
    }

    const nextStreak = row.last_checkin_date === row.yesterday ? Number(row.streak_days || 0) + 1 : 1;
    const rewardNgn = STREAK_REWARDS_NGN[Math.min(STREAK_REWARDS_NGN.length - 1, nextStreak - 1)];
    const rewardKobo = rewardNgn * 100;

    await client.query(
      `UPDATE public.profiles SET streak_days = $1, last_checkin_date = CURRENT_DATE WHERE id = $2`,
      [nextStreak, req.user!.id]
    );

    const wRes = await client.query<{ id: string }>(`SELECT id FROM public.wallets WHERE user_id = $1 FOR UPDATE`, [req.user!.id]);
    if (wRes.rowCount) {
      await postLedgerEntry({
        client,
        userId: req.user!.id,
        entryType: 'ADMIN_ADJUSTMENT',
        direction: 'CREDIT',
        amountKobo: rewardKobo,
        reference: `streak:${req.user!.id}:${row.today}`,
        idempotencyKey: `streak_checkin:${req.user!.id}:${row.today}`,
        metadata: { streakBonus: true, streakDays: nextStreak },
      });
      await client.query(
        `UPDATE public.wallets SET referral_points_kobo = COALESCE(referral_points_kobo, 0) + $1 WHERE user_id = $2`,
        [rewardKobo, req.user!.id]
      );
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, type)
         VALUES ($1, $2, $3, 'SYSTEM')`,
        [
          req.user!.id,
          `Day ${nextStreak} Streak Bonus: +₦${rewardNgn}`,
          `You claimed ₦${rewardNgn} in trading points for your Day ${nextStreak} check-in!`,
        ]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true, alreadyCheckedIn: false, streakDays: nextStreak, rewardNgn });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}));

communityRouter.get('/leaderboard', asyncHandler(async (_req, res) => {
  const q = await pool.query<{
    username: string;
    campus: string | null;
    department: string | null;
    streak_days: number;
    trades_count: number;
    volume_kobo: string;
    won_count: number;
    settled_count: number;
  }>(
    `SELECT
       p.username,
       p.campus,
       p.department,
       COALESCE(p.streak_days, 0)::int AS streak_days,
       COUNT(DISTINCT t.id)::int AS trades_count,
       COALESCE(SUM(t.cost_kobo), 0)::bigint AS volume_kobo,
       COALESCE((
         SELECT COUNT(*)::int
         FROM public.positions pos
         JOIN public.markets m ON m.id = pos.market_id
         WHERE pos.user_id = p.id
           AND m.status = 'RESOLVED'
           AND m.winning_outcome_id = pos.outcome_id
           AND pos.shares > 0
       ), 0)::int AS won_count,
       COALESCE((
         SELECT COUNT(*)::int
         FROM public.positions pos
         JOIN public.markets m ON m.id = pos.market_id
         WHERE pos.user_id = p.id
           AND m.status = 'RESOLVED'
           AND pos.shares > 0
       ), 0)::int AS settled_count
     FROM public.profiles p
     LEFT JOIN public.trades t ON t.user_id = p.id AND t.side = 'BUY'
     WHERE p.status = 'ACTIVE'
       AND COALESCE(p.username, '') <> ''
     GROUP BY p.id, p.username, p.campus, p.department, p.streak_days
     HAVING COUNT(t.id) > 0 OR COALESCE(p.streak_days, 0) > 0
     ORDER BY won_count DESC, volume_kobo DESC, streak_days DESC
     LIMIT 20`
  );
  const refQ = await pool.query<{ username: string; campus: string | null; ref_count: number }>(
    `SELECT p.username, p.campus, COUNT(*)::int AS ref_count
     FROM public.referrals r
     JOIN public.profiles p ON p.id = r.referrer_id
     WHERE COALESCE(p.username, '') <> ''
     GROUP BY p.id, p.username, p.campus
     ORDER BY ref_count DESC
     LIMIT 10`
  ).catch(() => ({ rows: [] as Array<{ username: string; campus: string | null; ref_count: number }> }));
  res.json({
    leaderboard: q.rows.map((r, idx) => ({
      rank: idx + 1,
      username: r.username,
      college: r.campus || 'FUNAAB',
      department: r.department || '',
      streakDays: Number(r.streak_days || 0),
      tradesCount: Number(r.trades_count || 0),
      volumeNgn: Math.round(Number(r.volume_kobo || 0) / 100),
      wonCount: Number(r.won_count || 0),
      winRate: r.settled_count > 0 ? Math.round((r.won_count / r.settled_count) * 100) : 0,
    })),
    topReferrers: refQ.rows.map((r, idx) => ({
      rank: idx + 1,
      username: r.username,
      college: r.campus || 'FUNAAB',
      referrals: Number(r.ref_count || 0),
    })),
  });
}));
