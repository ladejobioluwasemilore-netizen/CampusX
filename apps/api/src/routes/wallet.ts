import express, { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, withTransaction } from '../db/pool.js';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { checkIdempotency, saveIdempotencyResponse } from '../middleware/idempotency.js';
import { postLedgerEntry, reconcileUserWallet } from '../services/ledger.js';
import { postCreatorWalletEntry } from '../services/creatorWallet.js';
import { verifyUserWalletPin } from '../services/walletPin.js';
import { sendWalletSecurityPinEmail, sendDepositEmail, sendWithdrawalEmail } from '../services/email.js';
import { broadcastGlobalSync } from '../ws/liveMarkets.js';
import {
  initializeSquadCheckout,
  createSquadTransferReference,
  initiateSquadBankPayout,
  resolveWithdrawalBankAccount,
  verifyFlutterwaveSignature,
  verifyPaystackSignature,
  verifySquadSignature,
  verifySquadTransaction,
} from '../services/payments.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const walletRouter = Router();

walletRouter.get('/', requireAuth, asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  await pool.query(
    `INSERT INTO public.wallets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  let wRes = await pool.query(
    `SELECT id, currency, available_kobo, reserved_kobo, pending_kobo,
            COALESCE(test_credit_kobo, 0) AS test_credit_kobo,
            COALESCE(referral_points_kobo, 0) AS referral_points_kobo,
            is_sandbox, updated_at
     FROM public.wallets WHERE user_id = $1`,
    [userId]
  ).catch(() =>
    pool.query(
      `SELECT id, currency, available_kobo, reserved_kobo, pending_kobo,
              0::bigint AS test_credit_kobo, 0::bigint AS referral_points_kobo, is_sandbox, updated_at
       FROM public.wallets WHERE user_id = $1`,
      [userId]
    )
  );
  const ledgerRes = await pool.query(
    `SELECT id, entry_type, direction, amount_kobo, balance_after_kobo, reference, market_id, metadata, created_at
     FROM public.wallet_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId]
  );

  res.json({
    mode: env.PAYMENTS_MODE,
    modeLabel: env.PAYMENTS_MODE === 'sandbox' ? 'CampusX Sandbox Credits (Non-Monetary)' : 'Live NGN',
    wallet: wRes.rows[0] || { available_kobo: 0, reserved_kobo: 0, pending_kobo: 0, currency: 'NGN', is_sandbox: true },
    ledger: ledgerRes.rows,
  });
}));

// Sandbox faucet: explicitly disabled when PAYMENTS_MODE === 'live'
walletRouter.post('/sandbox-credit', requireAuth, checkIdempotency, asyncHandler(async (req, res) => {
  if (env.PAYMENTS_MODE !== 'sandbox') {
    res.status(403).json({ error: 'Sandbox credits are disabled in live mode' });
    return;
  }
  const schema = z.object({ amountNgn: z.number().min(100).max(50_000), walletPin: z.string().regex(/^\d{4}$/).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Amount must be between 100 and 50,000 Sandbox Credits' });
    return;
  }
  await verifyUserWalletPin(req.user!.id, parsed.data.walletPin);
  const amountKobo = Math.round(parsed.data.amountNgn * 100);
  const ref = `sbx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const result = await withTransaction(async (client) => {
    const ledger = await postLedgerEntry({
      client,
      userId: req.user!.id,
      entryType: 'SANDBOX_FAUCET',
      direction: 'CREDIT',
      amountKobo,
      reference: ref,
      idempotencyKey: req.headers['idempotency-key'] ? `sbx:${req.headers['idempotency-key']}` : null,
      metadata: { mode: 'sandbox', nonMonetary: true },
    });
    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type)
       VALUES ($1, 'Sandbox Credits Added', $2, 'DEPOSIT')`,
      [req.user!.id, `${parsed.data.amountNgn.toLocaleString()} CampusX Sandbox Credits added to your test wallet.`]
    );
    return ledger;
  });

  const body = { ok: true, isSandbox: true, balanceAfterKobo: result.balanceAfterKobo, reference: ref };
  broadcastGlobalSync('WALLET_UPDATED');
  await saveIdempotencyResponse(req, res, 201, body);
  res.status(201).json(body);
}));

// Initialize Paystack deposit (requires PAYSTACK_SECRET_KEY & PAYMENTS_MODE=live)
walletRouter.post('/deposits/init', requireAuth, checkIdempotency, asyncHandler(async (req, res) => {
  const schema = z.object({
    amountNgn: z.number().min(200).max(1_000_000),
    callbackUrl: z.string().url(),
    walletPin: z.string().regex(/^\d{4}$/).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid deposit request' });
    return;
  }
  await verifyUserWalletPin(req.user!.id, parsed.data.walletPin);

  if (env.PAYMENTS_MODE !== 'live' || !env.SQUAD_SECRET_KEY) {
    res.status(503).json({
      error: 'Real-money deposits are disabled until regulatory approval and SquadCo secret keys are configured.',
    });
    return;
  }

  const amountKobo = Math.round(parsed.data.amountNgn * 100);
  const reference = `dep_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const session = await initializeSquadCheckout({
    email: req.user!.email,
    amountKobo,
    reference,
    callbackUrl: parsed.data.callbackUrl,
  });

  const wRes = await pool.query<{ id: string }>(`SELECT id FROM public.wallets WHERE user_id = $1`, [req.user!.id]);
  await pool.query(
    `INSERT INTO public.deposits (user_id, wallet_id, provider, reference, amount_kobo, status, is_sandbox, provider_checkout_url)
     VALUES ($1, $2, 'SQUAD', $3, $4, 'PENDING', false, $5)`,
    [req.user!.id, wRes.rows[0].id, reference, amountKobo, session.authorizationUrl]
  );

  const body = { ok: true, reference, authorizationUrl: session.authorizationUrl };
  broadcastGlobalSync('WALLET_UPDATED');
  await saveIdempotencyResponse(req, res, 201, body);
  res.status(201).json(body);
}));

// Independent server-side verification when returning from Paystack checkout
walletRouter.get('/deposits/verify/:reference', requireAuth, asyncHandler(async (req, res) => {
  const reference = String(req.params.reference || '').trim();
  if (!reference) {
    res.status(400).json({ error: 'Reference is required', status: 'FAILED' });
    return;
  }

  const existingRes = await pool.query<{ id: string; user_id: string; amount_kobo: string; status: string }>(
    `SELECT id, user_id, amount_kobo, status FROM public.deposits WHERE reference = $1 LIMIT 1`,
    [reference]
  );
  if (!existingRes.rowCount) {
    res.status(404).json({ error: 'Deposit record not found', status: 'FAILED', reference });
    return;
  }
  const existing = existingRes.rows[0];
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden', status: 'FAILED', reference });
    return;
  }
  const existingAmountKobo = Number(existing.amount_kobo || 0);

  if (existing.status === 'COMPLETED') {
    const wRes = await pool.query<{ available_kobo: string }>(`SELECT available_kobo FROM public.wallets WHERE user_id = $1`, [existing.user_id]);
    res.json({
      ok: true,
      reference,
      status: 'SUCCESS',
      alreadyCredited: true,
      amountKobo: existingAmountKobo,
      balanceAfterKobo: Number(wRes.rows[0]?.available_kobo ?? 0),
    });
    return;
  }

  const verified = await verifySquadTransaction(reference);
  if (!verified.verified) {
    const psStatus = String(verified.status || 'unknown').toLowerCase();
    const isPending = ['pending', 'ongoing', 'processing', 'queued'].includes(psStatus);
    if (!isPending && existing.status === 'PENDING') {
      await pool.query(
        `UPDATE public.deposits SET status = 'FAILED', updated_at = now() WHERE id = $1 AND status = 'PENDING'`,
        [existing.id]
      );
      broadcastGlobalSync('WALLET_UPDATED');
    }
    res.status(isPending ? 202 : 400).json({
      ok: false,
      reference,
      status: isPending ? 'PENDING' : 'FAILED',
      paystackStatus: psStatus,
      amountKobo: existingAmountKobo,
      error: isPending
        ? 'Your payment is still pending confirmation from Paystack.'
        : `Payment not verified (${psStatus})`,
    });
    return;
  }

  const out = await withTransaction(async (client) => {
    const depRes = await client.query<{ id: string; user_id: string; amount_kobo: string; status: string }>(
      `SELECT id, user_id, amount_kobo, status FROM public.deposits WHERE reference = $1 FOR UPDATE`,
      [reference]
    );
    if (!depRes.rowCount) {
      throw Object.assign(new Error('Deposit record not found'), { status: 404 });
    }
    const dep = depRes.rows[0];
    if (dep.status === 'COMPLETED') {
      const wRes = await client.query<{ available_kobo: string }>(`SELECT available_kobo FROM public.wallets WHERE user_id = $1`, [dep.user_id]);
      return { alreadyCredited: true, amountKobo: Number(dep.amount_kobo), balanceAfterKobo: Number(wRes.rows[0]?.available_kobo ?? 0) };
    }
    if (Number(dep.amount_kobo) !== verified.amountKobo) {
      throw Object.assign(new Error('Deposit amount mismatch'), { status: 400 });
    }

    await client.query(
      `UPDATE public.deposits SET status = 'COMPLETED', verified_at = now(), updated_at = now() WHERE id = $1`,
      [dep.id]
    );
    const ledger = await postLedgerEntry({
      client,
      userId: dep.user_id,
      entryType: 'DEPOSIT',
      direction: 'CREDIT',
      amountKobo: verified.amountKobo,
      reference,
      idempotencyKey: `squad:${reference}`,
    });
    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type)
       VALUES ($1, 'Deposit Confirmed', $2, 'DEPOSIT')`,
      [dep.user_id, `₦${(verified.amountKobo / 100).toLocaleString()} credited to your wallet via Paystack.`]
    );
    return { alreadyCredited: false, amountKobo: verified.amountKobo, balanceAfterKobo: ledger.balanceAfterKobo };
  });

  broadcastGlobalSync('WALLET_UPDATED');
  if (!out.alreadyCredited && req.user?.email) {
    void sendDepositEmail({
      userId: req.user.id,
      to: req.user.email,
      fullName: req.user.fullName || 'Member',
      amountKobo: out.amountKobo,
      reference,
      balanceAfterKobo: out.balanceAfterKobo,
      provider: 'SquadCo',
    });
  }
  res.json({ ok: true, reference, status: 'SUCCESS', ...out });
}));

// Paystack signed webhook handler
walletRouter.post('/webhooks/paystack', express.raw({ type: 'application/json' }), asyncHandler(async (req, res) => {
  const sig = req.headers['x-paystack-signature'] as string | undefined;
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : req.body && typeof req.body === 'object'
      ? JSON.stringify(req.body)
      : '';
  if (!rawBody || (Buffer.isBuffer(rawBody) && rawBody.length === 0)) {
    res.status(400).json({ error: 'Empty or non-JSON webhook payload' });
    return;
  }
  const valid = verifyPaystackSignature(rawBody, sig);
  if (!valid) {
    res.status(401).json({ error: 'Invalid Paystack webhook signature' });
    return;
  }

  const payload = Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8')) : req.body;
  const eventType = String(payload?.event || '');
  const eventId = String(payload?.data?.id || payload?.data?.reference || '');
  const reference = String(payload?.data?.reference || '');

  if (['transfer.success', 'transfer.failed', 'transfer.reversed'].includes(eventType) && reference) {
    await withTransaction(async (client) => {
      const evtIns = await client.query(
        `INSERT INTO public.payment_events (provider, event_type, external_event_id, reference, signature_valid, payload, processed)
         VALUES ('PAYSTACK', $1, $2, $3, true, $4, true)
         ON CONFLICT (provider, external_event_id) DO NOTHING RETURNING id`,
        [eventType, `${eventType}:${eventId || reference}`, reference, JSON.stringify(payload)]
      );
      if (!evtIns.rowCount) return;

      const wRes = await client.query<{ id: string; user_id: string; amount_kobo: string; status: string }>(
        `SELECT id, user_id, amount_kobo, status FROM public.withdrawals WHERE reference = $1 FOR UPDATE`,
        [reference]
      );
      if (!wRes.rowCount) return;
      const wd = wRes.rows[0];
      if (['COMPLETED', 'REJECTED', 'FAILED'].includes(wd.status)) return;

      if (eventType === 'transfer.success') {
        await client.query(
          `UPDATE public.withdrawals SET status = 'COMPLETED', rejection_reason = NULL, updated_at = now() WHERE id = $1`,
          [wd.id]
        );
        await client.query(
          `INSERT INTO public.notifications (user_id, title, message, type) VALUES ($1, 'Withdrawal Completed', $2, 'WITHDRAWAL')`,
          [wd.user_id, `Your withdrawal ${reference} has been sent to your bank account.`]
        );
      } else {
        await client.query(
          `UPDATE public.withdrawals SET status = 'FAILED', rejection_reason = $1, updated_at = now() WHERE id = $2`,
          [String(payload?.data?.reason || eventType), wd.id]
        );
        await postLedgerEntry({
          client,
          userId: wd.user_id,
          entryType: 'WITHDRAWAL_RELEASE',
          direction: 'CREDIT',
          amountKobo: Number(wd.amount_kobo),
          reference,
          idempotencyKey: `wd_refund:${wd.id}`,
          metadata: { reason: eventType },
        });
        await client.query(
          `INSERT INTO public.notifications (user_id, title, message, type) VALUES ($1, 'Withdrawal Failed & Refunded', $2, 'WITHDRAWAL')`,
          [wd.user_id, `Your withdrawal ${reference} failed and was refunded to your wallet.`]
        );
      }
    });
    broadcastGlobalSync('WALLET_UPDATED');
    res.status(200).json({ received: true });
    return;
  }

  if (eventType !== 'charge.success' || !reference) {
    res.status(200).json({ received: true });
    return;
  }

  // Independent server-side verification
  const verified = await verifySquadTransaction(reference);
  if (!verified.verified) {
    res.status(400).json({ error: 'Transaction verification failed' });
    return;
  }

  await withTransaction(async (client) => {
    const evtIns = await client.query(
      `INSERT INTO public.payment_events (provider, event_type, external_event_id, reference, signature_valid, payload, processed)
       VALUES ('PAYSTACK', $1, $2, $3, true, $4, true)
       ON CONFLICT (provider, external_event_id) DO NOTHING RETURNING id`,
      [payload.event, eventId, reference, JSON.stringify(payload)]
    );
    if (!evtIns.rowCount) return; // Duplicate webhook

    const depRes = await client.query<{ id: string; user_id: string; amount_kobo: string; status: string }>(
      `SELECT id, user_id, amount_kobo, status FROM public.deposits WHERE reference = $1 FOR UPDATE`,
      [reference]
    );
    if (!depRes.rowCount || depRes.rows[0].status === 'COMPLETED') return;
    if (Number(depRes.rows[0].amount_kobo) !== verified.amountKobo) return;

    await client.query(`UPDATE public.deposits SET status = 'COMPLETED', verified_at = now(), updated_at = now() WHERE id = $1`, [
      depRes.rows[0].id,
    ]);
    await postLedgerEntry({
      client,
      userId: depRes.rows[0].user_id,
      entryType: 'DEPOSIT',
      direction: 'CREDIT',
      amountKobo: verified.amountKobo,
      reference,
      idempotencyKey: `squad:${reference}`,
    });
  });

  res.status(200).json({ received: true });
}));

// SquadCo signed webhook handler
walletRouter.post('/webhooks/squad', express.raw({ type: 'application/json' }), asyncHandler(async (req, res) => {
  const sig = (req.headers['x-squad-encrypted-body'] || req.headers['x-squad-signature']) as string | undefined;
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : req.body && typeof req.body === 'object'
      ? JSON.stringify(req.body)
      : '';
  if (!rawBody || (Buffer.isBuffer(rawBody) && rawBody.length === 0)) {
    res.status(400).json({ error: 'Empty or non-JSON webhook payload' });
    return;
  }
  if (!verifySquadSignature(rawBody, sig)) {
    res.status(401).json({ error: 'Invalid SquadCo webhook signature' });
    return;
  }

  const payload = Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8')) : req.body;
  const eventType = String(payload?.Event || payload?.event || '').toLowerCase();
  const bodyData = payload?.Body || payload?.data || payload || {};
  const reference = String(bodyData?.transaction_ref || bodyData?.reference || '');
  const eventId = String(bodyData?.id || reference || Date.now());
  const transactionType = String(bodyData?.transaction_type || '').toLowerCase();

  if (
    eventType === 'charge_successful' &&
    transactionType === 'transfer' &&
    String(bodyData?.transaction_status || '').toLowerCase() === 'success' &&
    reference
  ) {
    await withTransaction(async (client) => {
      const evtIns = await client.query(
        `INSERT INTO public.payment_events (provider, event_type, external_event_id, reference, signature_valid, payload, processed)
         VALUES ('SQUAD', $1, $2, $3, true, $4, true)
         ON CONFLICT (provider, external_event_id) DO NOTHING RETURNING id`,
        [eventType, `${eventType}:${eventId}`, reference, JSON.stringify(payload)]
      );
      if (!evtIns.rowCount) return;

      const wdRes = await client.query<{ id: string; user_id: string; fee_kobo: string; status: string }>(
        `SELECT id, user_id, fee_kobo, status FROM public.withdrawals WHERE provider_reference = $1 OR reference = $1 FOR UPDATE`,
        [reference]
      );
      if (!wdRes.rowCount || ['COMPLETED', 'REJECTED', 'FAILED'].includes(wdRes.rows[0].status)) return;

      await client.query(
        `UPDATE public.withdrawals SET status = 'COMPLETED', rejection_reason = NULL, updated_at = now() WHERE id = $1`,
        [wdRes.rows[0].id]
      );
      if (Number(wdRes.rows[0].fee_kobo || 0) > 0) {
        await postCreatorWalletEntry({
          client,
          sourceType: 'WITHDRAWAL_FEE',
          direction: 'CREDIT',
          amountKobo: Number(wdRes.rows[0].fee_kobo),
          reference,
          userId: wdRes.rows[0].user_id,
          idempotencyKey: `cw_wdfee:${wdRes.rows[0].id}`,
          metadata: { withdrawalId: wdRes.rows[0].id },
        });
      }
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, type) VALUES ($1, 'Withdrawal Completed', $2, 'WITHDRAWAL')`,
        [wdRes.rows[0].user_id, `Your withdrawal ${reference} has been sent to your bank account.`]
      );
    });
    broadcastGlobalSync('WALLET_UPDATED');
    broadcastGlobalSync('WITHDRAWAL_UPDATED');
    res.status(200).json({ received: true });
    return;
  }

  if (eventType !== 'charge_successful' || !reference) {
    res.status(200).json({ received: true });
    return;
  }

  const verified = await verifySquadTransaction(reference);
  if (!verified.verified) {
    res.status(400).json({ error: 'Transaction verification failed' });
    return;
  }

  await withTransaction(async (client) => {
    const evtIns = await client.query(
      `INSERT INTO public.payment_events (provider, event_type, external_event_id, reference, signature_valid, payload, processed)
       VALUES ('SQUAD', $1, $2, $3, true, $4, true)
       ON CONFLICT (provider, external_event_id) DO NOTHING RETURNING id`,
      [eventType, eventId, reference, JSON.stringify(payload)]
    );
    if (!evtIns.rowCount) return;

    const depRes = await client.query<{ id: string; user_id: string; amount_kobo: string; status: string }>(
      `SELECT id, user_id, amount_kobo, status FROM public.deposits WHERE reference = $1 FOR UPDATE`,
      [reference]
    );
    if (!depRes.rowCount || depRes.rows[0].status === 'COMPLETED') return;
    if (Number(depRes.rows[0].amount_kobo) !== verified.amountKobo) return;

    await client.query(`UPDATE public.deposits SET status = 'COMPLETED', verified_at = now(), updated_at = now() WHERE id = $1`, [
      depRes.rows[0].id,
    ]);
    await postLedgerEntry({
      client,
      userId: depRes.rows[0].user_id,
      entryType: 'DEPOSIT',
      direction: 'CREDIT',
      amountKobo: verified.amountKobo,
      reference,
      idempotencyKey: `squad:${reference}`,
    });
  });

  res.status(200).json({ received: true });
}));

// Flutterwave signed webhook handler
walletRouter.post('/webhooks/flutterwave', asyncHandler(async (req, res) => {
  const verifHash = req.headers['verif-hash'] as string | undefined;
  if (!verifyFlutterwaveSignature(verifHash)) {
    res.status(401).json({ error: 'Invalid Flutterwave webhook signature' });
    return;
  }
  res.status(200).json({ received: true });
}));

walletRouter.get('/resolve-account', requireAuth, asyncHandler(async (req, res) => {
  const bankName = String(req.query.bankName || '').trim();
  const accountNumber = String(req.query.accountNumber || '').trim();
  if (!bankName || !/^\d{10}$/.test(accountNumber)) {
    res.status(400).json({ error: 'Provide a valid bank name and 10-digit account number' });
    return;
  }
  const resolved = await resolveWithdrawalBankAccount({ bankName, accountNumber });
  if (!resolved.ok || !resolved.accountName) {
    res.status(422).json({ error: resolved.message || 'Could not verify bank account name' });
    return;
  }
  res.json({
    ok: true,
    accountName: resolved.accountName,
    bankCode: resolved.bankCode,
    accountNumber,
    verificationProvider: resolved.provider,
  });
}));

walletRouter.post('/withdrawals', requireAuth, checkIdempotency, asyncHandler(async (req, res) => {
  const schema = z.object({
    amountNgn: z.number().min(200).max(1_000_000),
    bankName: z.string().min(2).max(120),
    accountNumber: z.string().regex(/^\d{10}$/),
    accountName: z.string().min(2).max(120).optional(),
    walletPin: z.string().regex(/^\d{4}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid withdrawal request', details: parsed.error.flatten() });
    return;
  }

  await verifyUserWalletPin(req.user!.id, parsed.data.walletPin);

  if (env.PAYMENTS_MODE !== 'live') {
    res.status(503).json({
      error: 'Withdrawals are disabled in Sandbox mode until regulatory approval and payout provider credentials are active.',
    });
    return;
  }

  const d = parsed.data;
  const resolvedAccount = await resolveWithdrawalBankAccount({ bankName: d.bankName, accountNumber: d.accountNumber });
  const verifiedAccountName = resolvedAccount.accountName;
  if (!resolvedAccount.ok || !verifiedAccountName) {
    res.status(422).json({ error: resolvedAccount.message || 'Could not verify bank account name' });
    return;
  }
  const amountKobo = Math.round(d.amountNgn * 100);
  const feeKobo = Math.round(amountKobo * 0.08);
  const netKobo = Math.max(0, amountKobo - feeKobo);
  const ref = `wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const result = await withTransaction(async (client) => {
      const wRes = await client.query<{ id: string; available_kobo: string; test_credit_kobo?: string; referral_points_kobo?: string }>(
        `SELECT id, available_kobo, COALESCE(test_credit_kobo, 0) AS test_credit_kobo, COALESCE(referral_points_kobo, 0) AS referral_points_kobo FROM public.wallets WHERE user_id = $1 FOR UPDATE`,
        [req.user!.id]
      );
      if (!wRes.rowCount) throw Object.assign(new Error('Wallet not found'), { status: 404 });
      const w = wRes.rows[0];
      const testCredit = Number(w.test_credit_kobo ?? 0);
      const refPoints = Number(w.referral_points_kobo ?? 0);
      const withdrawableKobo = Math.max(0, Number(w.available_kobo) - testCredit - refPoints);
      if (withdrawableKobo < amountKobo) {
        throw Object.assign(
          new Error(
            refPoints > 0 && Number(w.available_kobo) - testCredit >= amountKobo
              ? 'Referral bonus points (₦100) cannot be withdrawn directly — use them to trade first.'
              : testCredit > 0
                ? 'Testing credit cannot be withdrawn.'
                : 'Insufficient wallet balance'
          ),
          { status: 400 }
        );
      }

      const resolvedAccountName = verifiedAccountName;

      const ledger = await postLedgerEntry({
        client,
        userId: req.user!.id,
        entryType: 'WITHDRAWAL_RESERVE',
        direction: 'DEBIT',
        amountKobo,
        reference: ref,
        idempotencyKey: req.headers['idempotency-key'] ? `wd:${req.user!.id}:${req.headers['idempotency-key']}` : null,
        metadata: { bankName: d.bankName, accountNumber: d.accountNumber, accountName: resolvedAccountName, feeKobo, netKobo },
      });

      let wCfg: { mode?: string; autoUntil?: string | null } | undefined;
      await client.query(`SAVEPOINT sp_wd_settings`);
      try {
        const wSettingsRes = await client.query<{ value: { mode?: string; autoUntil?: string | null } }>(
          `SELECT value FROM public.system_settings WHERE key = 'withdrawal_approval_mode' LIMIT 1`
        );
        wCfg = wSettingsRes.rows[0]?.value;
        if (wCfg?.mode === 'AUTO' && wCfg.autoUntil && new Date(wCfg.autoUntil) <= new Date()) {
          await client.query(
            `UPDATE public.system_settings SET value = '{"mode":"MANUAL","autoUntil":null}'::jsonb, updated_at = now() WHERE key = 'withdrawal_approval_mode'`
          );
        }
        await client.query(`RELEASE SAVEPOINT sp_wd_settings`);
      } catch {
        await client.query(`ROLLBACK TO SAVEPOINT sp_wd_settings`);
      }
      const isAutoActive =
        wCfg?.mode === 'AUTO' && (!wCfg.autoUntil || new Date(wCfg.autoUntil) > new Date());
      const wStatus = isAutoActive ? 'PROCESSING' : 'PENDING';
      const provider = env.PAYMENTS_MODE === 'live' ? 'SQUAD' : 'SANDBOX';
      const maskedAcc = d.accountNumber.length >= 4 ? `******${d.accountNumber.slice(-4)}` : d.accountNumber;
      const accName = resolvedAccountName;

      await client.query(
        `INSERT INTO public.withdrawals (user_id, wallet_id, provider, bank_name, account_number, account_number_masked, account_name, amount_kobo, fee_kobo, net_kobo, reference, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [req.user!.id, w.id, provider, d.bankName, d.accountNumber, maskedAcc, accName, amountKobo, feeKobo, netKobo, ref, wStatus]
      );

      return { balanceAfterKobo: ledger.balanceAfterKobo, reference: ref, feeKobo, netKobo, status: wStatus, accountName: accName };
    });

    const body: Record<string, unknown> = { ok: true, ...result };
    if (result.status === 'PROCESSING') {
      const transferReference = createSquadTransferReference(result.reference);
      if (transferReference) {
        await pool.query(
          `UPDATE public.withdrawals SET provider_reference = $1 WHERE reference = $2 AND status = 'PROCESSING'`,
          [transferReference, result.reference]
        );
      }
      const payout: Awaited<ReturnType<typeof initiateSquadBankPayout>> = await initiateSquadBankPayout({
        bankName: d.bankName,
        accountNumber: d.accountNumber,
        accountName: result.accountName,
        netKobo,
        reference: ref,
        transferReference: transferReference || undefined,
        reason: `CampusX withdrawal ${ref}`,
      }).catch((err: Error) => ({ ok: false, status: 'TRANSFER_UNKNOWN', message: err.message }));
      Object.assign(body, { payout });
      if (!payout.ok) {
        console.error('[POST /wallet/withdrawals] SquadCo payout failed:', payout);
        if (payout.status === 'TRANSFER_UNKNOWN') {
          await pool.query(
            `UPDATE public.withdrawals SET rejection_reason = $1, updated_at = now() WHERE reference = $2 AND status = 'PROCESSING'`,
            [payout.message || 'SquadCo transfer status is unknown; reconcile with Squad before retrying.', ref]
          );
          body.status = 'PROCESSING';
        } else {
          await pool.query(
            `UPDATE public.withdrawals SET status = 'PENDING', provider_reference = NULL, rejection_reason = $1, updated_at = now() WHERE reference = $2 AND status = 'PROCESSING'`,
            [payout.message || 'SquadCo payout requires manual review', ref]
          );
          body.status = 'PENDING';
        }
        body.payoutError = payout.message || 'SquadCo transfer could not be completed automatically.';
      } else {
        const finalStatus = await withTransaction(async (client) => {
          const statusRes = await client.query<{ id: string; user_id: string; fee_kobo: string; status: string }>(
            `UPDATE public.withdrawals
             SET status = CASE WHEN status = 'COMPLETED' OR $2 = 'COMPLETED' THEN 'COMPLETED' ELSE 'PROCESSING' END,
                 provider_reference = COALESCE($3, provider_reference),
                 rejection_reason = NULL, updated_at = now()
             WHERE reference = $1 AND status IN ('PROCESSING', 'COMPLETED')
             RETURNING id, user_id, fee_kobo, status`,
            [ref, payout.status.toUpperCase(), payout.transferCode || transferReference]
          );
          if (!statusRes.rowCount) throw new Error('Withdrawal state changed before payout could be finalized');
          const withdrawal = statusRes.rows[0];
          if (withdrawal.status === 'COMPLETED' && Number(withdrawal.fee_kobo || 0) > 0) {
            await postCreatorWalletEntry({
              client,
              sourceType: 'WITHDRAWAL_FEE',
              direction: 'CREDIT',
              amountKobo: Number(withdrawal.fee_kobo),
              reference: ref,
              userId: withdrawal.user_id,
              idempotencyKey: `cw_wdfee:${withdrawal.id}`,
              metadata: { withdrawalId: withdrawal.id },
            });
          }
          return withdrawal.status;
        });
        body.status = finalStatus;
      }
    }
    broadcastGlobalSync('WALLET_UPDATED');
    if (req.user?.email) {
      void sendWithdrawalEmail({
        userId: req.user.id,
        to: req.user.email,
        fullName: req.user.fullName || 'Member',
        status: body.status === 'COMPLETED' ? 'COMPLETED' : body.status === 'PROCESSING' ? 'APPROVED' : 'PENDING',
        amountKobo,
        feeKobo,
        netKobo,
        bankName: d.bankName,
        accountNumber: d.accountNumber,
        reference: ref,
      });
    }
    await saveIdempotencyResponse(req, res, 201, body);
    res.status(201).json(body);
  } catch (err: any) {
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status >= 500) {
      console.error('[POST /wallet/withdrawals] Error:', err?.code || '', err?.message || err);
    }
    res.status(status).json({ error: err?.message || err?.code || 'Withdrawal failed' });
  }
}));

walletRouter.get('/reconcile', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    const result = await reconcileUserWallet(client, req.user!.id);
    res.json(result);
  } finally {
    client.release();
  }
});

walletRouter.get('/pin-status', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query<{ has_pin: boolean }>(
    `SELECT (wallet_pin_hash IS NOT NULL) AS has_pin FROM public.wallets WHERE user_id = $1`,
    [req.user!.id]
  );
  res.json({ hasPin: Boolean(q.rows[0]?.has_pin) });
}));

walletRouter.post('/pin', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    currentPin: z.string().regex(/^\d{4}$/).optional(),
    newPin: z.string().regex(/^\d{4}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Wallet PIN must be exactly 4 digits' });
    return;
  }
  const wRes = await pool.query<{ wallet_pin_hash: string | null }>(
    `SELECT wallet_pin_hash FROM public.wallets WHERE user_id = $1`,
    [req.user!.id]
  );
  const existingHash = wRes.rows[0]?.wallet_pin_hash ?? null;
  if (existingHash) {
    await verifyUserWalletPin(req.user!.id, parsed.data.currentPin);
    if (await bcrypt.compare(parsed.data.newPin, existingHash)) {
      res.status(400).json({ error: 'New wallet PIN cannot be the same as your old PIN' });
      return;
    }
  }
  const nextHash = await bcrypt.hash(parsed.data.newPin, 10);
  await pool.query(
    `UPDATE public.wallets
     SET wallet_pin_hash = $1,
         wallet_pin_failed_attempts = 0,
         wallet_pin_locked_until = NULL,
         updated_at = now()
     WHERE user_id = $2`,
    [nextHash, req.user!.id]
  );
  if (req.user?.email) {
    void sendWalletSecurityPinEmail({
      userId: req.user.id,
      to: req.user.email,
      fullName: req.user.fullName || 'Member',
      action: existingHash ? 'CHANGED' : 'SET',
    });
  }
  res.json({ ok: true, hasPin: true });
}));

walletRouter.post('/pin/verify', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({ walletPin: z.string().regex(/^\d{4}$/) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter your 4-digit wallet PIN' });
    return;
  }
  await verifyUserWalletPin(req.user!.id, parsed.data.walletPin);
  res.json({ ok: true });
}));

walletRouter.post('/pin/reset', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    accountPassword: z.string().min(1),
    newPin: z.string().regex(/^\d{4}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Account password and a 4-digit new PIN are required' });
    return;
  }

  const supabaseKey = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.SUPABASE_URL || !supabaseKey || !req.user?.email) {
    res.status(503).json({ error: 'Password verification is unavailable right now.' });
    return;
  }

  const verifyResp = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    },
    body: JSON.stringify({
      email: req.user.email.trim().toLowerCase(),
      password: parsed.data.accountPassword,
    }),
  });

  if (!verifyResp.ok) {
    res.status(403).json({ error: 'Account password is incorrect' });
    return;
  }

  const curRes = await pool.query<{ wallet_pin_hash: string | null }>(
    `SELECT wallet_pin_hash FROM public.wallets WHERE user_id = $1`,
    [req.user.id]
  );
  const existingHash = curRes.rows[0]?.wallet_pin_hash ?? null;
  if (existingHash && (await bcrypt.compare(parsed.data.newPin, existingHash))) {
    res.status(400).json({ error: 'New wallet PIN cannot be the same as your old PIN' });
    return;
  }

  const nextHash = await bcrypt.hash(parsed.data.newPin, 10);
  await pool.query(
    `UPDATE public.wallets
     SET wallet_pin_hash = $1,
         wallet_pin_failed_attempts = 0,
         wallet_pin_locked_until = NULL,
         updated_at = now()
     WHERE user_id = $2`,
    [nextHash, req.user.id]
  );
  if (req.user?.email) {
    void sendWalletSecurityPinEmail({
      userId: req.user.id,
      to: req.user.email,
      fullName: req.user.fullName || 'Member',
      action: 'RESET',
    });
  }
  res.json({ ok: true, hasPin: true });
}));

walletRouter.get('/beneficiaries', requireAuth, asyncHandler(async (req, res) => {
  const q = await pool.query(
    `SELECT id, bank_name, account_number, account_name, created_at
     FROM public.user_beneficiaries WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
    [req.user!.id]
  ).catch(() => ({ rows: [] }));
  res.json({ beneficiaries: q.rows });
}));

walletRouter.post('/beneficiaries', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    bankName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().regex(/^\d{10}$/),
    accountName: z.string().trim().max(120).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid beneficiary details' });
    return;
  }
  const d = parsed.data;
  const q = await pool.query(
    `INSERT INTO public.user_beneficiaries (user_id, bank_name, account_number, account_name)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, bank_name, account_number)
     DO UPDATE SET account_name = excluded.account_name
     RETURNING *`,
    [req.user!.id, d.bankName, d.accountNumber, d.accountName]
  );
  res.status(201).json({ beneficiary: q.rows[0] });
}));

walletRouter.delete('/beneficiaries/:id', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(`DELETE FROM public.user_beneficiaries WHERE id = $1 AND user_id = $2`, [req.params.id, req.user!.id]);
  res.json({ ok: true });
}));
