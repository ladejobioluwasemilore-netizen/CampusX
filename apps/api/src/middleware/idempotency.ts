import type { NextFunction, Request, Response } from 'express';
import { pool } from '../db/pool.js';

/**
 * Enforce atomic idempotency on mutating financial endpoints via `Idempotency-Key` header.
 */
export async function checkIdempotency(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = req.headers['idempotency-key'];
  if (!key || typeof key !== 'string' || !req.user) {
    next();
    return;
  }

  const scopedKey = `${req.user.id}:${req.path}:${key}`;
  try {
    const lock = await pool.query<{ key: string }>(
      `INSERT INTO public.idempotency_keys (key, user_id, endpoint, status_code, response_body)
       VALUES ($1, $2, $3, 102, '{}'::jsonb)
       ON CONFLICT (key) DO NOTHING
       RETURNING key`,
      [scopedKey, req.user.id, req.path]
    );

    if (!lock.rowCount) {
      const existing = await pool.query<{ status_code: number; response_body: unknown }>(
        `SELECT status_code, response_body FROM public.idempotency_keys WHERE key = $1`,
        [scopedKey]
      );
      if (existing.rowCount && existing.rows[0].status_code !== 102) {
        res.status(existing.rows[0].status_code).json(existing.rows[0].response_body);
        return;
      }
      res.status(409).json({ error: 'A request with this Idempotency-Key is already in progress' });
      return;
    }

    res.locals.idempotencyScopedKey = scopedKey;
    res.locals.idempotencySaved = false;

    // Clean up in-progress lock if the handler fails without saving a final response
    res.on('finish', () => {
      if (!res.locals.idempotencySaved && res.statusCode >= 500) {
        pool.query(`DELETE FROM public.idempotency_keys WHERE key = $1 AND status_code = 102`, [scopedKey]).catch(() => {});
      }
    });

    next();
  } catch (err) {
    console.error('Idempotency check error:', err);
    next(err);
  }
}

export async function saveIdempotencyResponse(
  req: Request,
  res: Response,
  statusCode: number,
  body: unknown
): Promise<void> {
  const scopedKey = res.locals.idempotencyScopedKey as string | undefined;
  if (!scopedKey || !req.user) return;
  try {
    await pool.query(
      `UPDATE public.idempotency_keys
       SET status_code = $2, response_body = $3
       WHERE key = $1`,
      [scopedKey, statusCode, JSON.stringify(body)]
    );
    res.locals.idempotencySaved = true;
  } catch (err) {
    console.error('Failed to save idempotency response:', err);
  }
}
