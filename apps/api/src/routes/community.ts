import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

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
  res.status(201).json({ ok: true, ticket: q.rows[0] });
}));
