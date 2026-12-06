import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authRouter = Router();

authRouter.post('/resolve-identity', asyncHandler(async (req, res) => {
  const identity = typeof req.body?.identity === 'string' ? req.body.identity.trim() : '';
  if (!identity) {
    res.status(400).json({ error: 'Identity is required' });
    return;
  }
  if (identity.includes('@')) {
    res.json({ email: identity.toLowerCase() });
    return;
  }
  const clean = identity.replace(/^@/, '').toLowerCase();
  const r = await pool.query<{ email: string }>(
    `SELECT email FROM public.profiles WHERE lower(username) = $1 LIMIT 1`,
    [clean]
  );
  if (!r.rowCount) {
    res.status(404).json({ error: 'Account not found for that username' });
    return;
  }
  res.json({ email: r.rows[0].email });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = req.user!;
  const pRes = await pool.query(
    `SELECT id, email, username, full_name, phone, avatar_url, campus, department, level,
            student_id_verified, status, daily_trade_limit_kobo, notification_preferences,
            display_preferences, created_at, last_login_at
     FROM public.profiles WHERE id = $1`,
    [user.id]
  );

  res.json({
    user: {
      ...pRes.rows[0],
      roles: user.roles,
      permissions: Array.from(user.permissions),
      isSuperAdmin: user.isSuperAdmin,
      isAdmin: user.isAdmin,
    },
  });
}));

authRouter.get('/sessions', requireAuth, asyncHandler(async (req, res) => {
  const sRes = await pool.query(
    `SELECT id, user_agent, ip_address, created_at, last_seen_at, revoked_at
     FROM public.user_sessions
     WHERE user_id = $1
     ORDER BY last_seen_at DESC
     LIMIT 20`,
    [req.user!.id]
  );
  res.json({ sessions: sRes.rows });
}));

authRouter.post('/sessions/touch', requireAuth, asyncHandler(async (req, res) => {
  const ua = (req.headers['user-agent'] || '').slice(0, 250);
  const ip = req.ip || null;
  const r = await pool.query(
    `INSERT INTO public.user_sessions (user_id, user_agent, ip_address, last_seen_at)
     VALUES ($1, $2, $3, now())
     RETURNING id, created_at, last_seen_at`,
    [req.user!.id, ua, ip]
  );
  res.status(201).json({ session: r.rows[0] });
}));

authRouter.delete('/sessions/:id', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(
    `UPDATE public.user_sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user!.id]
  );
  res.json({ ok: true });
}));

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/).optional(),
  phone: z.string().max(30).optional().nullable(),
  campus: z.string().max(100).optional(),
  department: z.string().max(120).optional().nullable(),
  level: z.string().max(30).optional().nullable(),
  avatarUrl: z.string().url().max(500).optional().nullable(),
});

const RESERVED_ADMIN_USERNAMES = new Set([
  'jossy08',
  'digimide00',
  'farid10',
  'awwa_1',
  'honey13',
  'yusuph24',
]);

authRouter.put('/profile', requireAuth, asyncHandler(async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  if (d.username && RESERVED_ADMIN_USERNAMES.has(d.username.toLowerCase()) && !req.user!.isAdmin) {
    res.status(403).json({ error: 'This username is reserved' });
    return;
  }

  try {
    const updated = await pool.query(
      `UPDATE public.profiles
       SET full_name = COALESCE($1, full_name),
           username = COALESCE($2, username),
           phone = COALESCE($3, phone),
           campus = COALESCE($4, campus),
           department = COALESCE($5, department),
           level = COALESCE($6, level),
           avatar_url = COALESCE($7, avatar_url),
           updated_at = now()
       WHERE id = $8
       RETURNING id, email, username, full_name, phone, avatar_url, campus, department, level`,
      [
        d.fullName ?? null,
        d.username ?? null,
        d.phone ?? null,
        d.campus ?? null,
        d.department ?? null,
        d.level ?? null,
        d.avatarUrl ?? null,
        req.user!.id,
      ]
    );
    res.json({ profile: updated.rows[0] });
  } catch (err: any) {
    if (err?.code === '23505') {
      res.status(409).json({ error: 'Username is already taken' });
      return;
    }
    throw err;
  }
}));

authRouter.put('/preferences', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    notificationPreferences: z.record(z.boolean()).optional(),
    displayPreferences: z.record(z.union([z.string(), z.boolean()])).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences payload' });
    return;
  }

  const updated = await pool.query(
    `UPDATE public.profiles
     SET notification_preferences = COALESCE($1::jsonb, notification_preferences),
         display_preferences = COALESCE($2::jsonb, display_preferences),
         updated_at = now()
     WHERE id = $3
     RETURNING notification_preferences, display_preferences`,
    [
      parsed.data.notificationPreferences ? JSON.stringify(parsed.data.notificationPreferences) : null,
      parsed.data.displayPreferences ? JSON.stringify(parsed.data.displayPreferences) : null,
      req.user!.id,
    ]
  );
  res.json(updated.rows[0]);
}));

authRouter.put('/responsible-use', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    dailyTradeLimitKobo: z.number().int().min(100_000).max(500_000_000).optional(),
    selfExcludeDays: z.number().int().min(1).max(365).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid responsible-use settings' });
    return;
  }
  const { dailyTradeLimitKobo, selfExcludeDays } = parsed.data;
  const selfExcludedUntil = selfExcludeDays
    ? new Date(Date.now() + selfExcludeDays * 86_400_000).toISOString()
    : null;

  const updated = await pool.query(
    `UPDATE public.profiles
     SET daily_trade_limit_kobo = COALESCE($1, daily_trade_limit_kobo),
         self_excluded_until = COALESCE($2::timestamptz, self_excluded_until),
         updated_at = now()
     WHERE id = $3
     RETURNING daily_trade_limit_kobo, self_excluded_until`,
    [dailyTradeLimitKobo ?? null, selfExcludedUntil, req.user!.id]
  );
  res.json(updated.rows[0]);
}));

authRouter.post('/closure-request', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({ reason: z.string().trim().min(5).max(500) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a brief reason (5-500 chars)' });
    return;
  }
  const r = await pool.query(
    `INSERT INTO public.account_closure_requests (user_id, reason) VALUES ($1, $2) RETURNING id, status, created_at`,
    [req.user!.id, parsed.data.reason]
  );
  res.status(201).json({ ok: true, request: r.rows[0] });
}));
