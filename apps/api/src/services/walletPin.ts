import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_MINUTES = 15;
const PIN_CACHE_TTL_MS = 5 * 60_000;
const verifiedPinCache = new Map<string, { digest: string; expiresAt: number }>();

function pinDigest(pin: string, hash: string): string {
  return crypto.createHmac('sha256', hash).update(pin).digest('hex');
}

/**
 * Verifies that the user has configured a 4-digit wallet PIN, enforces brute-force
 * lockout after repeated failures, and validates the supplied PIN via bcrypt.
 */
export async function verifyUserWalletPin(userId: string, walletPin?: string): Promise<void> {
  const wRes = await pool.query<{
    wallet_pin_hash: string | null;
    wallet_pin_failed_attempts: number;
    wallet_pin_locked_until: string | null;
  }>(
    `SELECT wallet_pin_hash,
            COALESCE(wallet_pin_failed_attempts, 0) AS wallet_pin_failed_attempts,
            wallet_pin_locked_until
     FROM public.wallets
     WHERE user_id = $1`,
    [userId]
  );

  const row = wRes.rows[0];
  const hash = row?.wallet_pin_hash ?? null;
  if (!hash) {
    throw Object.assign(new Error('Set a 4-digit wallet PIN before continuing'), { status: 400 });
  }

  if (row?.wallet_pin_locked_until && new Date(row.wallet_pin_locked_until).getTime() > Date.now()) {
    const minsLeft = Math.max(1, Math.ceil((new Date(row.wallet_pin_locked_until).getTime() - Date.now()) / 60000));
    throw Object.assign(
      new Error(`Too many incorrect wallet PIN attempts. Try again in ${minsLeft} minute${minsLeft === 1 ? '' : 's'}, or use Forgot Wallet PIN.`),
      { status: 429 }
    );
  }

  if (!walletPin || !/^\d{4}$/.test(walletPin)) {
    throw Object.assign(new Error('Enter your 4-digit wallet PIN to continue'), { status: 400 });
  }

  const digest = pinDigest(walletPin, hash);
  const cached = verifiedPinCache.get(userId);
  const ok =
    cached && cached.expiresAt > Date.now() && cached.digest === digest
      ? true
      : await bcrypt.compare(walletPin, hash);
  if (!ok) {
    verifiedPinCache.delete(userId);
    const nextAttempts = Number(row?.wallet_pin_failed_attempts || 0) + 1;
    if (nextAttempts >= MAX_PIN_ATTEMPTS) {
      await pool.query(
        `UPDATE public.wallets
         SET wallet_pin_failed_attempts = $1,
             wallet_pin_locked_until = now() + ($2 || ' minutes')::interval,
             updated_at = now()
         WHERE user_id = $3`,
        [nextAttempts, String(PIN_LOCK_MINUTES), userId]
      );
      throw Object.assign(
        new Error(`Too many incorrect wallet PIN attempts. Wallet PIN locked for ${PIN_LOCK_MINUTES} minutes. Use Forgot Wallet PIN to reset.`),
        { status: 429 }
      );
    }
    await pool.query(
      `UPDATE public.wallets
       SET wallet_pin_failed_attempts = $1,
           updated_at = now()
       WHERE user_id = $2`,
      [nextAttempts, userId]
    );
    const remaining = MAX_PIN_ATTEMPTS - nextAttempts;
    throw Object.assign(
      new Error(`Wallet PIN is incorrect (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`),
      { status: 403 }
    );
  }

  verifiedPinCache.set(userId, { digest, expiresAt: Date.now() + PIN_CACHE_TTL_MS });

  if (Number(row?.wallet_pin_failed_attempts || 0) > 0 || row?.wallet_pin_locked_until) {
    await pool.query(
      `UPDATE public.wallets
       SET wallet_pin_failed_attempts = 0,
           wallet_pin_locked_until = NULL,
           updated_at = now()
       WHERE user_id = $1`,
      [userId]
    );
  }
}
