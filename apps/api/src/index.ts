import http from 'node:http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { initLiveMarketWs } from './ws/liveMarkets.js';
import { authRouter } from './routes/auth.js';
import { marketsRouter } from './routes/markets.js';
import { tradesRouter } from './routes/trades.js';
import { walletRouter } from './routes/wallet.js';
import { communityRouter } from './routes/community.js';
import { adminRouter } from './routes/admin.js';
import { riskRouter, analyticsRouter } from './routes/riskAnalytics.js';
import { initiatePaystackBankPayout, resolvePaystackBankAccount } from './services/payments.js';

export const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://accounts.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", 'https://accounts.google.com', 'https://*.supabase.co', 'wss://*.supabase.co', 'ws:', 'wss:'],
        frameSrc: ['https://accounts.google.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
  })
);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || env.allowedOrigins.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin)) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
    credentials: true,
  })
);

// Preserve raw body for Paystack / SquadCo webhook signature verification
app.use((req, res, next) => {
  if (
    req.originalUrl.startsWith('/api/wallet/webhooks/paystack') ||
    req.originalUrl.startsWith('/api/wallet/webhooks/squad') ||
    req.originalUrl.startsWith('/api/deposits/webhooks/paystack')
  ) {
    next();
  } else {
    express.json({ limit: '64kb' })(req, res, next);
  }
});

app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 600,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/ping' || req.path === '/health',
  })
);

const handlePing = (req: express.Request, res: express.Response) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }
  res.status(200).json({
    ok: true,
    status: 'alive',
    service: 'CampusX 2.0 API',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
};

app.all('/', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    handlePing(req, res);
    return;
  }
  next();
});
app.get('/ping', handlePing);
app.head('/ping', handlePing);
app.get('/api/ping', handlePing);
app.head('/api/ping', handlePing);

app.get('/api/health', async (_req, res) => {
  let dbConnected = false;
  if (env.DATABASE_URL) {
    try {
      await pool.query('SELECT 1');
      dbConnected = true;
    } catch {
      dbConnected = false;
    }
  }
  res.status(dbConnected || !env.DATABASE_URL ? 200 : 503).json({
    ok: true,
    service: 'CampusX 2.0 API',
    version: '2.0.0',
    paymentsMode: env.PAYMENTS_MODE,
    database: dbConnected ? 'connected' : env.DATABASE_URL ? 'disconnected' : 'not_configured',
    timestamp: new Date().toISOString(),
  });
});

// Primary & alias route groups
app.use('/api/auth', authRouter);
app.use('/api/users', authRouter);
app.use('/api/profiles', authRouter);
app.use('/api/markets', marketsRouter);
app.use('/api/trades', tradesRouter);
app.use('/api/positions', (req, res, next) => {
  if (req.url === '/' || req.url === '') req.url = '/portfolio';
  tradesRouter(req, res, next);
});
app.use('/api/portfolio', (req, res, next) => {
  if (req.url === '/' || req.url === '') req.url = '/portfolio';
  tradesRouter(req, res, next);
});
app.use('/api/wallet', walletRouter);
app.use('/api/deposits', (req, res, next) => {
  req.url = `/deposits${req.url === '/' ? '' : req.url}`;
  walletRouter(req, res, next);
});
app.use('/api/withdrawals', (req, res, next) => {
  req.url = `/withdrawals${req.url === '/' ? '' : req.url}`;
  walletRouter(req, res, next);
});
app.use('/api/transactions', (req, res, next) => {
  if (req.url === '/' || req.url === '') req.url = '/';
  walletRouter(req, res, next);
});
app.use('/api/community', communityRouter);
app.use('/api/notifications', (req, res, next) => {
  req.url = `/notifications${req.url === '/' ? '' : req.url}`;
  communityRouter(req, res, next);
});
app.use('/api/suggestions', (req, res, next) => {
  req.url = `/suggestions${req.url === '/' ? '' : req.url}`;
  communityRouter(req, res, next);
});
app.use('/api/disputes', (req, res, next) => {
  req.url = `/disputes${req.url === '/' ? '' : req.url}`;
  communityRouter(req, res, next);
});
app.use('/api/support', (req, res, next) => {
  req.url = `/support${req.url === '/' ? '' : req.url}`;
  communityRouter(req, res, next);
});
app.use('/api/risk', riskRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/settlements', adminRouter);

app.use((err: Error & { status?: number; code?: string }, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.code === '22P02') {
    res.status(400).json({ error: 'Invalid identifier format' });
    return;
  }
  const status = typeof err.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) {
    console.error(`Unhandled API error [${req.method} ${req.originalUrl}]:`, err.code || '', err.message);
  }
  res.status(status).json({ error: status >= 500 ? (err.message || 'Unexpected server error') : err.message });
});

async function ensureSchemaReady() {
  if (!env.DATABASE_URL) return;
  const runSafe = async (label: string, sql: string) => {
    try {
      await pool.query(sql);
    } catch (err) {
      console.warn(`Schema sync (${label}):`, (err as Error).message);
    }
  };
  await runSafe('wallets.test_credit_kobo', `ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS test_credit_kobo bigint NOT NULL DEFAULT 0;`);
  await runSafe('payments.allow_squad_provider', `
    ALTER TABLE public.deposits DROP CONSTRAINT IF EXISTS deposits_provider_check;
    ALTER TABLE public.deposits
      ADD CONSTRAINT deposits_provider_check
      CHECK (provider IN ('PAYSTACK', 'SQUAD', 'FLUTTERWAVE', 'BANK_TRANSFER', 'SANDBOX'));
    ALTER TABLE public.withdrawals DROP CONSTRAINT IF EXISTS withdrawals_provider_check;
    ALTER TABLE public.withdrawals
      ADD CONSTRAINT withdrawals_provider_check
      CHECK (provider IN ('PAYSTACK', 'SQUAD', 'FLUTTERWAVE', 'BANK_TRANSFER', 'SANDBOX'));
  `);
  await runSafe('wallets.pin_security_columns', `
    ALTER TABLE public.wallets
      ADD COLUMN IF NOT EXISTS wallet_pin_failed_attempts integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS wallet_pin_locked_until timestamptz;
  `);
  await runSafe('market_positions.ticket_group', `
    ALTER TABLE public.market_positions
      ADD COLUMN IF NOT EXISTS ticket_group text;
  `);
  await runSafe('admin.revoke_adekunlemichael2008_v1', `
    DO $$
    DECLARE
      target_id uuid;
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'revoke_admin_adekunlemichael2008_v1') THEN
        SELECT id INTO target_id FROM public.profiles WHERE lower(email) = 'adekunlemichael2008@gmail.com' LIMIT 1;
        IF target_id IS NOT NULL THEN
          DELETE FROM public.admin_permissions
          WHERE admin_role_id IN (SELECT id FROM public.admin_roles WHERE user_id = target_id);
          DELETE FROM public.admin_roles WHERE user_id = target_id;
        END IF;
        INSERT INTO public.system_settings (key, value)
        VALUES ('revoke_admin_adekunlemichael2008_v1', jsonb_build_object('revoked', true, 'email', 'adekunlemichael2008@gmail.com'))
        ON CONFLICT (key) DO NOTHING;
      END IF;
    END $$;
  `);
  await runSafe('admin.keep_only_super_admin_v1', `
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'keep_only_super_admin_v1') THEN
        DELETE FROM public.admin_permissions
        WHERE admin_role_id IN (
          SELECT ar.id
          FROM public.admin_roles ar
          LEFT JOIN public.profiles p ON p.id = ar.user_id
          WHERE ar.role_code <> 'SUPER_ADMIN'
            AND lower(COALESCE(p.email, '')) <> 'progjossytech@gmail.com'
        );
        DELETE FROM public.admin_roles ar
        WHERE ar.role_code <> 'SUPER_ADMIN'
          AND NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = ar.user_id AND lower(p.email) = 'progjossytech@gmail.com'
          );
        INSERT INTO public.system_settings (key, value)
        VALUES ('keep_only_super_admin_v1', jsonb_build_object('done', true, 'at', now()))
        ON CONFLICT (key) DO NOTHING;
      END IF;
    END $$;
  `);

  await runSafe('withdrawals.manual_payout_columns', `
    ALTER TABLE public.withdrawals
      ADD COLUMN IF NOT EXISTS bank_transfer_reference text,
      ADD COLUMN IF NOT EXISTS payment_confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS payment_confirmed_at timestamptz,
      ADD COLUMN IF NOT EXISTS admin_notes text;
  `);

  await runSafe('profiles.welcome_email_sent_at', `
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS welcome_email_sent_at timestamptz,
      ADD COLUMN IF NOT EXISTS streak_days integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_checkin_date date,
      ADD COLUMN IF NOT EXISTS ambassador_code text;
  `);
  await runSafe('ambassador_codes.table', `
    CREATE TABLE IF NOT EXISTS public.ambassador_codes (
      code text PRIMARY KEY,
      owner_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
      label text NOT NULL DEFAULT '',
      commission_bps integer NOT NULL DEFAULT 500,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await runSafe('push_subscriptions.table', `
    CREATE TABLE IF NOT EXISTS public.push_subscriptions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
      endpoint text NOT NULL UNIQUE,
      p256dh text NOT NULL,
      auth text NOT NULL,
      user_agent text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
  `);
  await runSafe('market_comments.table', `
    CREATE TABLE IF NOT EXISTS public.market_comments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
      body text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_market_comments_market_id ON public.market_comments(market_id, created_at DESC);
  `);
  await runSafe('email_logs.table', `
    CREATE TABLE IF NOT EXISTS public.email_logs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
      recipient_email text NOT NULL,
      template text NOT NULL,
      subject text NOT NULL,
      status text NOT NULL,
      provider_id text,
      error_message text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await runSafe('withdrawals.columns', `
    ALTER TABLE public.withdrawals
      ADD COLUMN IF NOT EXISTS bank_name text,
      ADD COLUMN IF NOT EXISTS account_number text,
      ADD COLUMN IF NOT EXISTS account_number_masked text,
      ADD COLUMN IF NOT EXISTS account_name text,
      ADD COLUMN IF NOT EXISTS net_kobo bigint;
    ALTER TABLE public.withdrawals
      ALTER COLUMN provider SET DEFAULT 'PAYSTACK';
  `);
  await runSafe('wallets.drop_test_credit_trigger', `
    DROP TRIGGER IF EXISTS trg_wallets_testing_trade_credit ON public.wallets;
    DROP FUNCTION IF EXISTS public.grant_testing_trade_credit_on_wallet_insert();
  `);
  await runSafe('wallets.reset_all_once', `
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'wallets_cleared_zero_v1') THEN
        UPDATE public.wallets
        SET available_kobo = 0,
            reserved_kobo = 0,
            pending_kobo = 0,
            test_credit_kobo = 0,
            updated_at = now();
        INSERT INTO public.system_settings (key, value)
        VALUES ('wallets_cleared_zero_v1', '{"cleared":true}'::jsonb)
        ON CONFLICT (key) DO NOTHING;
      END IF;
    END $$;
  `);
  await runSafe('wallets.super_admin_real_10k_v1', `
    DO $$
    DECLARE
      sa_id uuid;
      new_bal bigint;
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'super_admin_real_10k_v1') THEN
        SELECT p.id INTO sa_id
        FROM public.profiles p
        LEFT JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role_code = 'SUPER_ADMIN'
        WHERE ur.user_id IS NOT NULL OR lower(p.email) = 'progjossytech@gmail.com'
        ORDER BY (ur.user_id IS NOT NULL) DESC, p.created_at ASC
        LIMIT 1;

        IF sa_id IS NOT NULL THEN
          INSERT INTO public.wallets (user_id, available_kobo, test_credit_kobo)
          VALUES (sa_id, 1000000, 0)
          ON CONFLICT (user_id)
          DO UPDATE SET available_kobo = public.wallets.available_kobo + 1000000,
                        test_credit_kobo = 0,
                        updated_at = now()
          RETURNING available_kobo INTO new_bal;

          INSERT INTO public.wallet_ledger (user_id, entry_type, direction, amount_kobo, balance_after_kobo, reference, idempotency_key, metadata)
          VALUES (sa_id, 'DEPOSIT', 'CREDIT', 1000000, new_bal, 'sa_real_10k_v1', 'super_admin_real_10k_v1', '{"source":"super_admin_grant","realMoney":true}'::jsonb)
          ON CONFLICT DO NOTHING;

          INSERT INTO public.system_settings (key, value)
          VALUES ('super_admin_real_10k_v1', jsonb_build_object('userId', sa_id, 'amountKobo', 1000000))
          ON CONFLICT (key) DO NOTHING;
        END IF;
      END IF;
    END $$;
  `);
  await runSafe('wallets.credit_pelumiadedayo08_600_v1', `
    DO $$
    DECLARE
      target_id uuid;
      target_wallet_id uuid;
      new_bal bigint;
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'credit_pelumiadedayo08_600_v1') THEN
        SELECT id INTO target_id
        FROM public.profiles
        WHERE lower(email) = 'pelumiadedayo08@gmail.com'
        LIMIT 1;

        IF target_id IS NOT NULL THEN
          INSERT INTO public.wallets (user_id, available_kobo, test_credit_kobo)
          VALUES (target_id, 60000, 0)
          ON CONFLICT (user_id)
          DO UPDATE SET available_kobo = public.wallets.available_kobo + 60000,
                        updated_at = now()
          RETURNING id, available_kobo INTO target_wallet_id, new_bal;

          INSERT INTO public.wallet_ledger (wallet_id, user_id, entry_type, direction, amount_kobo, balance_after_kobo, currency, reference, idempotency_key, metadata)
          VALUES (target_wallet_id, target_id, 'DEPOSIT', 'CREDIT', 60000, new_bal, 'NGN', 'credit_pelumiadedayo08_600_v1', 'credit_pelumiadedayo08_600_v1', '{"source":"admin_real_credit","withdrawable":true}'::jsonb)
          ON CONFLICT DO NOTHING;

          INSERT INTO public.system_settings (key, value)
          VALUES ('credit_pelumiadedayo08_600_v1', jsonb_build_object('userId', target_id, 'amountKobo', 60000, 'withdrawable', true))
          ON CONFLICT (key) DO NOTHING;
        END IF;
      END IF;
    END $$;
  `);
  await runSafe('wallets.credit_progjossytech_1000_v1', `
    DO $$
    DECLARE
      target_id uuid;
      target_wallet_id uuid;
      new_bal bigint;
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'credit_progjossytech_1000_v1') THEN
        SELECT id INTO target_id
        FROM public.profiles
        WHERE lower(email) = 'progjossytech@gmail.com'
        LIMIT 1;

        IF target_id IS NOT NULL THEN
          INSERT INTO public.wallets (user_id, available_kobo, test_credit_kobo)
          VALUES (target_id, 100000, 0)
          ON CONFLICT (user_id)
          DO UPDATE SET available_kobo = public.wallets.available_kobo + 100000,
                        updated_at = now()
          RETURNING id, available_kobo INTO target_wallet_id, new_bal;

          INSERT INTO public.wallet_ledger (wallet_id, user_id, entry_type, direction, amount_kobo, balance_after_kobo, currency, reference, idempotency_key, metadata)
          VALUES (target_wallet_id, target_id, 'DEPOSIT', 'CREDIT', 100000, new_bal, 'NGN', 'credit_progjossytech_1000_v1', 'credit_progjossytech_1000_v1', '{"source":"admin_real_credit","withdrawable":true}'::jsonb)
          ON CONFLICT DO NOTHING;

          INSERT INTO public.system_settings (key, value)
          VALUES ('credit_progjossytech_1000_v1', jsonb_build_object('userId', target_id, 'amountKobo', 100000, 'withdrawable', true))
          ON CONFLICT (key) DO NOTHING;
        END IF;
      END IF;
    END $$;
  `);
  await runSafe('markets.settlement_100ngn', `
    ALTER TABLE public.markets
      ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
      ADD COLUMN IF NOT EXISTS resolved_outcome_id uuid;
    ALTER TABLE public.market_resolutions
      ADD COLUMN IF NOT EXISTS settled_at timestamptz;
    UPDATE public.markets
    SET settlement_value_kobo = 10000,
        updated_at = now()
    WHERE settlement_value_kobo = 100;
  `);
  await runSafe('user_beneficiaries.table', `
    CREATE TABLE IF NOT EXISTS public.user_beneficiaries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
      bank_name text NOT NULL,
      account_number text NOT NULL,
      account_name text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_id, bank_name, account_number)
    );
  `);
  try {
    const done = await pool.query(`SELECT 1 FROM public.system_settings WHERE key = 'process_pelumiadedayo08_wd_v1' LIMIT 1`);
    if (!done.rowCount) {
      const pendingWds = await pool.query<{
        id: string;
        bank_name: string;
        account_number: string;
        account_name: string | null;
        amount_kobo: string;
        net_kobo: string | null;
        reference: string;
      }>(
        `SELECT w.id, w.bank_name, w.account_number, w.account_name, w.amount_kobo, w.net_kobo, w.reference
         FROM public.withdrawals w
         JOIN public.profiles p ON p.id = w.user_id
         WHERE lower(p.email) = 'pelumiadedayo08@gmail.com'
           AND w.status IN ('PENDING', 'APPROVED')
         ORDER BY w.created_at DESC
         LIMIT 5`
      );
      for (const wd of pendingWds.rows) {
        if (wd.bank_name && wd.account_number) {
          const resolved = await resolvePaystackBankAccount({ bankName: wd.bank_name, accountNumber: wd.account_number }).catch(() => ({ ok: false as const, accountName: undefined }));
          const accName = resolved.accountName || wd.account_name || 'CampusX Member';
          const payout = await initiatePaystackBankPayout({
            bankName: wd.bank_name,
            accountNumber: wd.account_number,
            accountName: accName,
            netKobo: Number(wd.net_kobo || wd.amount_kobo),
            reference: wd.reference,
            reason: `CampusX withdrawal ${wd.reference}`,
          }).catch((err: Error) => ({ ok: false, status: 'TRANSFER_ERROR', message: err.message }));
          await pool.query(
            `UPDATE public.withdrawals
             SET status = $1, account_name = $2, rejection_reason = $3, reviewed_at = now(), updated_at = now()
             WHERE id = $4`,
            [payout.ok ? 'APPROVED' : 'PENDING', accName, payout.ok ? null : (payout.message || 'Paystack transfer error'), wd.id]
          ).catch(() => {});
          console.log('[Startup Pelumi Withdrawal Payout]', wd.reference, payout);
        }
      }
      await pool.query(
        `INSERT INTO public.system_settings (key, value) VALUES ('process_pelumiadedayo08_wd_v1', $1) ON CONFLICT (key) DO NOTHING`,
        [JSON.stringify({ processed: pendingWds.rowCount || 0 })]
      ).catch(() => {});
    }
  } catch (err) {
    console.warn('Schema sync (process_pelumiadedayo08_wd_v1):', (err as Error).message);
  }

  // One-time settlement of Round 1 Collegiate Debate markets & Round 2 advancing colleges update
  try {
    const doneDebate = await pool.query(`SELECT 1 FROM public.system_settings WHERE key = 'settle_round1_college_debates_v1' LIMIT 1`);
    if (!doneDebate.rowCount) {
      const { executeMarketSettlement } = await import('./services/settlement.js');
      const { withTransaction } = await import('./db/pool.js');
      const admRes = await pool.query<{ id: string }>(
        `SELECT COALESCE((SELECT user_id FROM public.admin_roles WHERE role_code = 'SUPER_ADMIN' LIMIT 1), (SELECT id FROM public.profiles LIMIT 1)) AS id`
      );
      const approverId = admRes.rows[0]?.id;
      if (approverId) {
        const round1Rules: Array<{ pattern: string; action: 'RESOLVE' | 'CANCEL_VOID'; winnerCode?: 'YES' | 'NO'; note: string }> = [
          { pattern: '%Verbal Clash 1%', action: 'RESOLVE', winnerCode: 'NO', note: 'COLVET proceeded to Round 2' },
          { pattern: '%Verbal Clash 2%', action: 'RESOLVE', winnerCode: 'NO', note: 'COLCOMPS proceeded to Round 2' },
          { pattern: '%Verbal Clash 3%', action: 'RESOLVE', winnerCode: 'YES', note: 'COLFHEC proceeded to Round 2' },
          { pattern: '%Verbal Clash 4%', action: 'RESOLVE', winnerCode: 'YES', note: 'COLBIOS proceeded to Round 2' },
          { pattern: '%Verbal Clash 5%', action: 'CANCEL_VOID', note: 'Defending champion COLENG joined Round 2' },
        ];
        for (const rule of round1Rules) {
          const mRes = await pool.query<{ id: string; status: string }>(
            `SELECT id, status FROM public.markets WHERE title ILIKE $1 AND title NOT ILIKE '%Hall Debate%' LIMIT 1`,
            [rule.pattern]
          );
          const mkt = mRes.rows[0];
          if (!mkt || mkt.status === 'RESOLVED' || mkt.status === 'CANCELLED') continue;
          await withTransaction(async (client) => {
            let outcomeId: string | null = null;
            if (rule.action === 'RESOLVE' && rule.winnerCode) {
              const oRes = await client.query<{ id: string }>(
                `SELECT id FROM public.market_outcomes WHERE market_id = $1 AND upper(code) = $2 LIMIT 1`,
                [mkt.id, rule.winnerCode]
              );
              outcomeId = oRes.rows[0]?.id ?? null;
            }
            await client.query(
              `INSERT INTO public.market_resolutions (market_id, proposed_by, resolution_action, proposed_outcome_id, official_source_url, evidence_notes, status)
               VALUES ($1, $2, $3, $4, 'FUNAABSU Literary Week 2026 — Official Round 1 Result', $5, 'PROPOSED')
               ON CONFLICT (market_id) DO UPDATE SET resolution_action = EXCLUDED.resolution_action, proposed_outcome_id = EXCLUDED.proposed_outcome_id, evidence_notes = EXCLUDED.evidence_notes, status = 'PROPOSED'`,
              [mkt.id, approverId, rule.action, outcomeId, rule.note]
            );
            await executeMarketSettlement({ client, marketId: mkt.id, approverId });
          }).catch((e) => console.warn('[Debate Round 1 settle]', rule.pattern, (e as Error).message));
        }

        // Update / seed the Round 2 Collegiate Debate Champion market with the 5 advancing colleges
        const round2Title = 'Which college will win the FUNAABSU Collegiate Debate (Next Round)?';
        const existsR2 = await pool.query(`SELECT id FROM public.markets WHERE title = $1 LIMIT 1`, [round2Title]);
        if (!existsR2.rowCount) {
          const catRes = await pool.query<{ id: string }>(`SELECT id FROM public.categories WHERE slug IN ('academic','campus-life') LIMIT 1`);
          if (catRes.rowCount) {
            const b = 100;
            const colleges = [
              { code: 'COLENG', label: 'COLENG (Defending Champion)', p: 0.24 },
              { code: 'COLCOMPS', label: 'COLCOMPS', p: 0.20 },
              { code: 'COLFHEC', label: 'COLFHEC', p: 0.19 },
              { code: 'COLBIOS', label: 'COLBIOS', p: 0.19 },
              { code: 'COLVET', label: 'COLVET', p: 0.18 },
            ];
            const insM = await pool.query<{ id: string }>(
              `INSERT INTO public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, settlement_value_kobo, closes_at, resolution_criteria, resolution_source, college_code, metadata)
               VALUES ($1, $2, $3, 'academic', 'MULTI', 'OPEN', $4, 200, 10000, now() + interval '14 days', $5, 'FUNAABSU Literary Week 2026 / Literary & Debating Society', 'Inter-college', '{"round":2}'::jsonb)
               RETURNING id`,
              [
                round2Title,
                'FUNAABSU Literary Week 2026 — Collegiate Debate Next Round. Advancing colleges: COLCOMPS, COLFHEC, COLBIOS, COLVET, and defending champion COLENG.',
                catRes.rows[0].id,
                b,
                'Resolves to the college officially declared winner of the FUNAABSU Collegiate Debate.',
              ]
            );
            const mid = insM.rows[0].id;
            for (let i = 0; i < colleges.length; i++) {
              const col = colleges[i];
              const qInit = b * Math.log(col.p);
              const insO = await pool.query<{ id: string }>(
                `INSERT INTO public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
                 VALUES ($1, $2, $3, $4, $5, $5) RETURNING id`,
                [mid, i, col.code, col.label, qInit]
              );
              await pool.query(
                `INSERT INTO public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
                 VALUES ($1, $2, $3, $3, $4)`,
                [mid, insO.rows[0].id, col.p, Number((1 / col.p).toFixed(4))]
              );
            }
          }
        }
      }
      await pool.query(
        `INSERT INTO public.system_settings (key, value) VALUES ('settle_round1_college_debates_v1', '{"done":true}'::jsonb) ON CONFLICT (key) DO NOTHING`
      ).catch(() => {});
    }
  } catch (err) {
    console.warn('Schema sync (settle_round1_college_debates_v1):', (err as Error).message);
  }
}

async function runMarketAutoLockSweep() {
  if (!env.DATABASE_URL) return;
  try {
    const locked = await pool.query<{ id: string }>(
      `UPDATE public.markets
       SET status = 'PAUSED',
           metadata = jsonb_set(COALESCE(metadata, '{}'::jsonb), '{auto_locked}', 'true'::jsonb),
           updated_at = now()
       WHERE status = 'OPEN'
         AND closes_at IS NOT NULL
         AND closes_at <= now()
       RETURNING id`
    );
    if (locked.rowCount && locked.rowCount > 0) {
      const { broadcastGlobalSync } = await import('./ws/liveMarkets.js');
      for (const row of locked.rows) {
        broadcastGlobalSync('MARKET_UPDATED', row.id);
      }
      console.log(`[AutoLock] Locked ${locked.rowCount} market(s) past closes_at.`);
    }
    const opened = await pool.query<{ id: string }>(
      `UPDATE public.markets
       SET status = 'OPEN',
           updated_at = now()
       WHERE status = 'COMING_SOON'
         AND metadata->>'scheduledOpenAt' IS NOT NULL
         AND (metadata->>'scheduledOpenAt')::timestamptz <= now()
       RETURNING id`
    );
    if (opened.rowCount && opened.rowCount > 0) {
      const { broadcastGlobalSync } = await import('./ws/liveMarkets.js');
      for (const row of opened.rows) {
        broadcastGlobalSync('MARKET_UPDATED', row.id);
      }
      console.log(`[AutoOpen] Opened ${opened.rowCount} scheduled market(s).`);
    }
  } catch (err) {
    console.warn('[AutoLock]', (err as Error).message);
  }
}

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));
  const server = http.createServer(app);
  initLiveMarketWs(server);
  ensureSchemaReady().finally(() => {
    void runMarketAutoLockSweep();
    const autoLockTimer = setInterval(() => void runMarketAutoLockSweep(), 60_000);
    autoLockTimer.unref?.();
    server.listen(env.PORT, () => {
      console.log(`CampusX 2.0 API listening on port ${env.PORT} (paymentsMode=${env.PAYMENTS_MODE})`);
    });
  });
}

export default app;
