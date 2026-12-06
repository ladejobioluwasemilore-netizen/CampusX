import type { PoolClient } from 'pg';

export type LedgerEntryType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'WITHDRAWAL_RESERVE'
  | 'WITHDRAWAL_RELEASE'
  | 'TRADE_DEBIT'
  | 'TRADE_CREDIT'
  | 'FEE_DEBIT'
  | 'SETTLEMENT_CREDIT'
  | 'REFUND_CREDIT'
  | 'REVERSAL'
  | 'ADMIN_ADJUSTMENT'
  | 'SANDBOX_FAUCET';

export interface PostLedgerInput {
  client: PoolClient;
  userId: string;
  entryType: LedgerEntryType;
  direction: 'CREDIT' | 'DEBIT';
  amountKobo: number;
  reference: string;
  marketId?: string | null;
  tradeId?: string | null;
  idempotencyKey?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Atomically lock the user's wallet row, verify sufficient funds for DEBIT,
 * update available_kobo, and append an immutable wallet_ledger entry.
 */
export async function postLedgerEntry(input: PostLedgerInput): Promise<{ walletId: string; balanceAfterKobo: number }> {
  const { client, userId, entryType, direction, amountKobo, reference, marketId, tradeId, idempotencyKey, metadata } = input;
  if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
    throw new Error('Ledger amountKobo must be a positive integer');
  }

  // Ensure wallet exists, then lock row FOR UPDATE
  await client.query(
    `INSERT INTO public.wallets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );

  const wRes = await client.query<{ id: string; available_kobo: string }>(
    `SELECT id, available_kobo FROM public.wallets WHERE user_id = $1 FOR UPDATE`,
    [userId]
  );
  if (!wRes.rowCount) throw new Error('Wallet not found');

  const walletId = wRes.rows[0].id;
  const currentBalance = Number(wRes.rows[0].available_kobo);
  const nextBalance = direction === 'CREDIT' ? currentBalance + amountKobo : currentBalance - amountKobo;

  if (nextBalance < 0) {
    throw new Error('Insufficient wallet balance');
  }

  await client.query(
    `UPDATE public.wallets SET available_kobo = $1, updated_at = now() WHERE id = $2`,
    [nextBalance, walletId]
  );

  await client.query(
    `INSERT INTO public.wallet_ledger
      (wallet_id, user_id, entry_type, direction, amount_kobo, balance_after_kobo, currency, reference, market_id, trade_id, idempotency_key, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, 'NGN', $7, $8, $9, $10, $11)`,
    [
      walletId,
      userId,
      entryType,
      direction,
      amountKobo,
      nextBalance,
      reference,
      marketId ?? null,
      tradeId ?? null,
      idempotencyKey ?? null,
      JSON.stringify(metadata ?? {}),
    ]
  );

  return { walletId, balanceAfterKobo: nextBalance };
}

/**
 * Reconcile a user's wallet available_kobo against the sum of their wallet_ledger entries.
 */
export async function reconcileUserWallet(client: PoolClient, userId: string): Promise<{
  walletBalanceKobo: number;
  ledgerComputedKobo: number;
  matched: boolean;
}> {
  const wRes = await client.query<{ available_kobo: string }>(
    `SELECT available_kobo FROM public.wallets WHERE user_id = $1`,
    [userId]
  );
  const walletBalanceKobo = wRes.rowCount ? Number(wRes.rows[0].available_kobo) : 0;

  const lRes = await client.query<{ net_kobo: string }>(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_kobo ELSE -amount_kobo END), 0) AS net_kobo
     FROM public.wallet_ledger WHERE user_id = $1`,
    [userId]
  );
  const ledgerComputedKobo = Number(lRes.rows[0].net_kobo);

  return {
    walletBalanceKobo,
    ledgerComputedKobo,
    matched: walletBalanceKobo === ledgerComputedKobo,
  };
}
