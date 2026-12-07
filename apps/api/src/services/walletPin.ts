import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';

/**
 * Verifies that the user has configured a 4-digit wallet PIN and that the
 * supplied PIN matches the stored bcrypt hash.
 */
export async function verifyUserWalletPin(userId: string, walletPin?: string): Promise<void> {
  const wRes = await pool.query<{ wallet_pin_hash: string | null }>(
    `SELECT wallet_pin_hash FROM public.wallets WHERE user_id = $1`,
    [userId]
  );
  const hash = wRes.rows[0]?.wallet_pin_hash ?? null;
  if (!hash) {
    throw Object.assign(new Error('Set a 4-digit wallet PIN before continuing'), { status: 400 });
  }
  if (!walletPin || !/^\d{4}$/.test(walletPin)) {
    throw Object.assign(new Error('Enter your 4-digit wallet PIN to continue'), { status: 400 });
  }
  const ok = await bcrypt.compare(walletPin, hash);
  if (!ok) {
    throw Object.assign(new Error('Wallet PIN is incorrect'), { status: 403 });
  }
}
