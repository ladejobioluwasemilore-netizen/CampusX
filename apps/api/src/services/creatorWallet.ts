import type { PoolClient } from 'pg';

export type CreatorWalletSourceType =
  | 'TRADE_FEE'
  | 'SELL_DEDUCTION'
  | 'TRADE_LOSS'
  | 'WITHDRAWAL_FEE'
  | 'WITHDRAWAL_RESERVE'
  | 'WITHDRAWAL_RELEASE'
  | 'WITHDRAWAL_PAYOUT';

export async function postCreatorWalletEntry(params: {
  client: PoolClient;
  sourceType: CreatorWalletSourceType;
  direction: 'CREDIT' | 'DEBIT';
  amountKobo: number;
  reference: string;
  marketId?: string | null;
  tradeId?: string | null;
  userId?: string | null;
  idempotencyKey?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<{ balanceAfterKobo: number; skipped?: boolean }> {
  const {
    client,
    sourceType,
    direction,
    amountKobo,
    reference,
    marketId,
    tradeId,
    userId,
    idempotencyKey,
    metadata,
  } = params;

  if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
    throw new Error('Creator wallet amountKobo must be a positive integer');
  }

  await client.query(`INSERT INTO public.creator_wallet (id) VALUES ('CREATOR_TREASURY') ON CONFLICT (id) DO NOTHING`);

  if (idempotencyKey) {
    const dup = await client.query<{ balance_after_kobo: string }>(
      `SELECT balance_after_kobo FROM public.creator_wallet_ledger WHERE idempotency_key = $1 LIMIT 1`,
      [idempotencyKey]
    );
    if (dup.rowCount) {
      return { balanceAfterKobo: Number(dup.rows[0].balance_after_kobo), skipped: true };
    }
  }

  const wRes = await client.query<{ available_kobo: string }>(
    `SELECT available_kobo FROM public.creator_wallet WHERE id = 'CREATOR_TREASURY' FOR UPDATE`
  );
  const currentBalance = Number(wRes.rows[0]?.available_kobo || 0);
  const nextBalance = direction === 'CREDIT' ? currentBalance + amountKobo : currentBalance - amountKobo;

  if (nextBalance < 0) {
    throw Object.assign(new Error('Insufficient creator wallet balance'), { status: 400 });
  }

  const feeDelta = sourceType === 'TRADE_FEE' ? amountKobo : 0;
  const sellDelta = sourceType === 'SELL_DEDUCTION' ? amountKobo : 0;
  const lossDelta = sourceType === 'TRADE_LOSS' ? amountKobo : 0;
  const wdFeeDelta = sourceType === 'WITHDRAWAL_FEE' ? amountKobo : 0;
  const wdDelta =
    sourceType === 'WITHDRAWAL_RESERVE'
      ? amountKobo
      : sourceType === 'WITHDRAWAL_RELEASE'
        ? -amountKobo
        : 0;

  await client.query(
    `UPDATE public.creator_wallet
     SET available_kobo = $1,
         total_fees_kobo = total_fees_kobo + $2,
         total_sell_deductions_kobo = total_sell_deductions_kobo + $3,
         total_trade_losses_kobo = total_trade_losses_kobo + $4,
         total_withdrawal_fees_kobo = total_withdrawal_fees_kobo + $5,
         total_withdrawn_kobo = GREATEST(0, total_withdrawn_kobo + $6),
         updated_at = now()
     WHERE id = 'CREATOR_TREASURY'`,
    [nextBalance, feeDelta, sellDelta, lossDelta, wdFeeDelta, wdDelta]
  );

  await client.query(
    `INSERT INTO public.creator_wallet_ledger
      (source_type, direction, amount_kobo, balance_after_kobo, reference, market_id, trade_id, user_id, idempotency_key, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      sourceType,
      direction,
      amountKobo,
      nextBalance,
      reference,
      marketId ?? null,
      tradeId ?? null,
      userId ?? null,
      idempotencyKey ?? null,
      JSON.stringify(metadata ?? {}),
    ]
  );

  return { balanceAfterKobo: nextBalance };
}
