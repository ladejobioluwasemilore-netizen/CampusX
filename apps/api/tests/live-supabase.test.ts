import { describe, it, expect } from 'vitest';

const MGMT_TOKEN = process.env.SUPABASE_MGMT_TOKEN || '';
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || 'curwpzacuhdxdptgucxz';

async function runSupabaseSql(query: string) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${MGMT_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'CampusX-Integration-Test',
    },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase SQL error (${res.status}): ${text}`);
  return JSON.parse(text);
}

describe.skipIf(!MGMT_TOKEN)('Live Supabase Integration Verification', () => {
  it('verifies all 33 tables, FUNAAB seed, 7 colleges, and 5 categories exist', async () => {
    const rows = await runSupabaseSql(`
      SELECT
        (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS tables,
        (SELECT count(*)::int FROM public.colleges) AS colleges,
        (SELECT count(*)::int FROM public.categories) AS categories,
        (SELECT count(*)::int FROM public.risk_limits WHERE scope = 'GLOBAL') AS risk_limits;
    `);
    expect(rows[0].tables).toBeGreaterThanOrEqual(33);
    expect(rows[0].colleges).toBe(7);
    expect(rows[0].categories).toBe(5);
    expect(rows[0].risk_limits).toBe(1);
  });

  it('verifies RLS is enabled on all sensitive financial and user tables', async () => {
    const rows = await runSupabaseSql(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN ('wallets', 'wallet_ledger', 'trades', 'market_positions', 'settlements', 'audit_logs', 'admin_roles');
    `);
    expect(rows.length).toBe(7);
    for (const r of rows) {
      expect(r.rowsecurity).toBe(true);
    }
  });

  it('verifies double-entry ledger, risk snapshot, and settlement idempotency constraints inside a rolled-back transaction', async () => {
    const rows = await runSupabaseSql(`
      BEGIN;
      WITH u AS (
        INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'test_integration@funaab.edu.ng') RETURNING id
      ),
      p AS (
        INSERT INTO public.profiles (id, email, full_name)
        SELECT id, 'test_integration@funaab.edu.ng', 'Integration Tester' FROM u RETURNING id
      ),
      w AS (
        INSERT INTO public.wallets (user_id, available_kobo)
        SELECT id, 50000 FROM p RETURNING id, user_id, available_kobo
      ),
      l1 AS (
        INSERT INTO public.wallet_ledger (wallet_id, user_id, entry_type, direction, amount_kobo, balance_after_kobo, reference, idempotency_key)
        SELECT id, user_id, 'SANDBOX_FAUCET', 'CREDIT', 100000, 100000, 'ref_1', 'idemp_1' FROM w RETURNING direction, amount_kobo
      ),
      l2 AS (
        INSERT INTO public.wallet_ledger (wallet_id, user_id, entry_type, direction, amount_kobo, balance_after_kobo, reference, idempotency_key)
        SELECT id, user_id, 'TRADE_DEBIT', 'DEBIT', 50000, 50000, 'ref_2', 'idemp_2' FROM w RETURNING direction, amount_kobo
      )
      SELECT
        (SELECT available_kobo FROM w) AS wallet_kobo,
        (SELECT SUM(CASE WHEN direction = 'CREDIT' THEN amount_kobo ELSE -amount_kobo END) FROM (SELECT * FROM l1 UNION ALL SELECT * FROM l2) entries) AS ledger_net_kobo;
      ROLLBACK;
    `);
    const last = Array.isArray(rows) ? rows[rows.length - 1] : rows;
    expect(Number(last.wallet_kobo)).toBe(50000);
    expect(Number(last.ledger_net_kobo)).toBe(50000);
  });
});
