import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db/pool.js';
import { requireAuth, requireAdmin, type AdminPermission } from '../middleware/auth.js';
import { seedQuantitiesFromProbabilities, lmsrPrices } from '@campusx/shared';
import { calculateOutcomeOdds } from '@campusx/shared';
import { executeMarketSettlement } from '../services/settlement.js';
import { postLedgerEntry } from '../services/ledger.js';
import { postCreatorWalletEntry } from '../services/creatorWallet.js';
import { verifyUserWalletPin } from '../services/walletPin.js';
import { sendDepositEmail, sendWithdrawalEmail, sendSupportUpdateEmail } from '../services/email.js';
import { initiateSquadBankPayout, verifySquadTransaction } from '../services/payments.js';
import { broadcastGlobalSync } from '../ws/liveMarkets.js';
import { getVapidPublicKey, sendTestPushToUser, sendUserPushNotification } from '../services/webPush.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const adminRouter = Router();
for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
  const orig = adminRouter[method].bind(adminRouter) as (...args: any[]) => Router;
  (adminRouter as any)[method] = (path: any, ...handlers: any[]) =>
    orig(path, ...handlers.map((h) => (typeof h === 'function' ? asyncHandler(h) : h)));
}
adminRouter.use(requireAuth, requireAdmin());

async function logAudit(params: {
  actorId: string;
  actorRoles: string[];
  action: string;
  entityType: string;
  entityId?: string;
  beforeState?: unknown;
  afterState?: unknown;
  ip?: string;
}) {
  await pool.query(
    `INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      params.actorId,
      params.actorRoles.join(','),
      params.action,
      params.entityType,
      params.entityId ?? null,
      params.beforeState ? JSON.stringify(params.beforeState) : null,
      params.afterState ? JSON.stringify(params.afterState) : null,
      params.ip ?? null,
    ]
  );
}

// ----------------------------------------------------------------------------
// OVERVIEW & ANALYTICS
// ----------------------------------------------------------------------------
adminRouter.get('/overview', async (_req, res) => {
  const [users, markets, finance, alerts] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active, COUNT(*) FILTER (WHERE status = 'SUSPENDED')::int AS suspended FROM public.profiles`),
    pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open, COUNT(*) FILTER (WHERE status = 'CLOSED')::int AS closed, COALESCE(SUM(total_volume_kobo), 0)::bigint AS volume_kobo FROM public.markets`),
    pool.query(`SELECT COALESCE(SUM(fee_kobo), 0)::bigint AS total_fees_kobo FROM public.trade_fees`),
    pool.query(`SELECT rs.*, m.title AS market_title FROM public.risk_snapshots rs LEFT JOIN public.markets m ON m.id = rs.market_id ORDER BY rs.created_at DESC LIMIT 10`),
  ]);

  res.json({
    users: users.rows[0],
    markets: markets.rows[0],
    totalFeesKobo: Number(finance.rows[0].total_fees_kobo),
    recentRiskSnapshots: alerts.rows,
  });
});

// ----------------------------------------------------------------------------
// SUPER ADMIN: ASSIGN & REVOKE ADMIN ROLES / PERMISSIONS
// ----------------------------------------------------------------------------
const rolePermissionsMap: Record<string, AdminPermission[]> = {
  SUPER_ADMIN: [
    'MANAGE_ADMINS', 'MANAGE_USERS', 'MANAGE_MARKETS', 'RESOLVE_MARKETS',
    'APPROVE_SETTLEMENT', 'MANAGE_FINANCE', 'MANAGE_RISK', 'MANAGE_SPORTS',
    'MANAGE_ANNOUNCEMENTS', 'VIEW_SYSTEM_HEALTH', 'VIEW_AUDIT_LOGS',
  ],
  CEO: ['MANAGE_ADMINS', 'MANAGE_USERS', 'MANAGE_MARKETS', 'APPROVE_SETTLEMENT', 'MANAGE_FINANCE', 'MANAGE_RISK', 'VIEW_AUDIT_LOGS'],
  BACKEND_DEV: ['VIEW_SYSTEM_HEALTH', 'VIEW_AUDIT_LOGS'],
  FINANCIAL_EXPERT: ['MANAGE_FINANCE', 'MANAGE_RISK', 'APPROVE_SETTLEMENT', 'VIEW_AUDIT_LOGS'],
  PRODUCT_MANAGER: ['MANAGE_MARKETS', 'RESOLVE_MARKETS', 'MANAGE_USERS', 'MANAGE_SPORTS', 'MANAGE_ANNOUNCEMENTS', 'VIEW_AUDIT_LOGS'],
  PR_MANAGER: ['MANAGE_ANNOUNCEMENTS'],
  SPORTS_ANALYST: ['MANAGE_SPORTS', 'MANAGE_MARKETS'],
};

adminRouter.get('/roles', requireAdmin('MANAGE_ADMINS'), async (_req, res) => {
  const q = await pool.query(
    `SELECT ar.id, ar.user_id, p.email, p.full_name, ar.role_code, ar.role_title, ar.status, ar.created_at,
            COALESCE(array_agg(ap.permission) FILTER (WHERE ap.permission IS NOT NULL), '{}') AS permissions
     FROM public.admin_roles ar
     JOIN public.profiles p ON p.id = ar.user_id
     LEFT JOIN public.admin_permissions ap ON ap.admin_role_id = ar.id
     GROUP BY ar.id, p.email, p.full_name
     ORDER BY ar.created_at DESC`
  );
  res.json({ adminRoles: q.rows });
});

const adminPermissionEnum = z.enum([
  'MANAGE_ADMINS',
  'MANAGE_USERS',
  'MANAGE_MARKETS',
  'RESOLVE_MARKETS',
  'APPROVE_SETTLEMENT',
  'MANAGE_FINANCE',
  'MANAGE_RISK',
  'MANAGE_SPORTS',
  'MANAGE_ANNOUNCEMENTS',
  'VIEW_SYSTEM_HEALTH',
  'VIEW_AUDIT_LOGS',
]);

adminRouter.post('/roles/assign', requireAdmin('MANAGE_ADMINS'), async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    roleCode: z.enum(['SUPER_ADMIN', 'CEO', 'BACKEND_DEV', 'FINANCIAL_EXPERT', 'PRODUCT_MANAGER', 'PR_MANAGER', 'SPORTS_ANALYST']),
    roleTitle: z.string().min(2).max(100),
    customPermissions: z.array(adminPermissionEnum).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role assignment payload' });
    return;
  }

  const d = parsed.data;
  if (d.roleCode === 'SUPER_ADMIN' && !req.user!.isSuperAdmin) {
    res.status(403).json({ error: 'Only a Super Admin can assign SUPER_ADMIN' });
    return;
  }
  if (d.customPermissions && !req.user!.isSuperAdmin) {
    res.status(403).json({ error: 'Only a Super Admin can assign customPermissions' });
    return;
  }

  const uRes = await pool.query<{ id: string }>(`SELECT id FROM public.profiles WHERE lower(email) = lower($1)`, [d.email]);
  if (!uRes.rowCount) {
    res.status(404).json({ error: 'User must register an account first before receiving admin access' });
    return;
  }
  const targetUserId = uRes.rows[0].id;
  const permissions = (d.customPermissions as AdminPermission[] | undefined) ?? rolePermissionsMap[d.roleCode] ?? [];

  await withTransaction(async (client) => {
    const rIns = await client.query<{ id: string }>(
      `INSERT INTO public.admin_roles (user_id, role_code, role_title, status, assigned_by)
       VALUES ($1, $2, $3, 'ACTIVE', $4)
       ON CONFLICT (user_id, role_code)
       DO UPDATE SET role_title = excluded.role_title, status = 'ACTIVE', assigned_by = excluded.assigned_by, updated_at = now()
       RETURNING id`,
      [targetUserId, d.roleCode, d.roleTitle, req.user!.id]
    );
    const roleId = rIns.rows[0].id;
    await client.query(`DELETE FROM public.admin_permissions WHERE admin_role_id = $1`, [roleId]);
    for (const perm of permissions) {
      await client.query(
        `INSERT INTO public.admin_permissions (admin_role_id, permission) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [roleId, perm]
      );
    }
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'ASSIGN_ADMIN_ROLE',
    entityType: 'ADMIN_ROLE',
    entityId: targetUserId,
    afterState: { email: d.email, roleCode: d.roleCode, permissions },
    ip: req.ip,
  });

  broadcastGlobalSync('ROLE_UPDATED');
  res.status(201).json({ ok: true, message: `Assigned ${d.roleCode} to ${d.email}` });
});

adminRouter.post('/roles/revoke', requireAdmin('MANAGE_ADMINS'), async (req, res) => {
  const schema = z.object({ userId: z.string().uuid(), roleCode: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid revoke request' });
    return;
  }
  if (parsed.data.userId === req.user!.id && parsed.data.roleCode === 'SUPER_ADMIN') {
    res.status(400).json({ error: 'Cannot revoke your own SUPER_ADMIN role' });
    return;
  }

  await pool.query(
    `UPDATE public.admin_roles SET status = 'REVOKED', updated_at = now() WHERE user_id = $1 AND role_code = $2`,
    [parsed.data.userId, parsed.data.roleCode]
  );

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'REVOKE_ADMIN_ROLE',
    entityType: 'ADMIN_ROLE',
    entityId: parsed.data.userId,
    afterState: { roleCode: parsed.data.roleCode, status: 'REVOKED' },
    ip: req.ip,
  });

  broadcastGlobalSync('ROLE_UPDATED');
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// USER MANAGEMENT
// ----------------------------------------------------------------------------
adminRouter.get('/users', requireAdmin('MANAGE_USERS'), async (_req, res) => {
  const q = await pool.query(
    `SELECT p.id, p.email, p.username, p.full_name, p.campus, p.department, p.level, p.status,
            p.created_at, p.last_login_at,
            COALESCE(w.available_kobo, 0)::bigint AS available_kobo,
            COALESCE(tr.trade_count, 0)::int AS trade_count,
            COALESCE(tr.traded_kobo, 0)::bigint AS traded_kobo,
            COALESCE(array_agg(ar.role_code) FILTER (WHERE ar.status = 'ACTIVE'), '{}') AS admin_roles
     FROM public.profiles p
     LEFT JOIN public.wallets w ON w.user_id = p.id
     LEFT JOIN (
       SELECT user_id, COUNT(*) AS trade_count, COALESCE(SUM(net_amount_kobo), 0) AS traded_kobo
       FROM public.trades
       GROUP BY user_id
     ) tr ON tr.user_id = p.id
     LEFT JOIN public.admin_roles ar ON ar.user_id = p.id
     GROUP BY p.id, w.available_kobo, tr.trade_count, tr.traded_kobo
     ORDER BY p.created_at DESC
     LIMIT 250`
  );
  res.json({ users: q.rows });
});

adminRouter.get('/users/:id/activity', requireAdmin('MANAGE_USERS'), async (req, res) => {
  const userId = String(req.params.id || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    res.status(400).json({ error: 'Invalid user id' });
    return;
  }

  const userRes = await pool.query(
    `SELECT p.id, p.email, p.username, p.full_name, p.campus, p.department, p.level, p.status,
            p.created_at, p.last_login_at,
            COALESCE(w.available_kobo, 0) AS available_kobo,
            COALESCE(w.reserved_kobo, 0) AS reserved_kobo,
            COALESCE(w.pending_kobo, 0) AS pending_kobo
     FROM public.profiles p
     LEFT JOIN public.wallets w ON w.user_id = p.id
     WHERE p.id = $1`,
    [userId]
  );
  if (!userRes.rowCount) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const [positionsRes, tradesRes, ledgerRes, depositsRes, withdrawalsRes, auditRes, disputesRes, suggestionsRes] = await Promise.all([
    pool.query(
      `SELECT mp.id, mp.market_id, m.title AS market_title, m.status AS market_status,
              mp.outcome_id, mo.label AS outcome_label, mp.shares, mp.avg_entry_price,
              mp.total_cost_kobo, mp.realized_pnl_kobo, mp.status AS position_status, mp.updated_at
       FROM public.market_positions mp
       JOIN public.markets m ON m.id = mp.market_id
       JOIN public.market_outcomes mo ON mo.id = mp.outcome_id
       WHERE mp.user_id = $1
       ORDER BY mp.updated_at DESC
       LIMIT 200`,
      [userId]
    ).catch((err) => { console.error('admin user positions query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT t.id, t.market_id, m.title AS market_title, mo.label AS outcome_label,
              t.side, t.shares, t.gross_amount_kobo AS gross_kobo, t.fee_kobo, t.net_amount_kobo AS net_kobo,
              t.price_before, t.price_after, t.created_at
       FROM public.trades t
       JOIN public.markets m ON m.id = t.market_id
       JOIN public.market_outcomes mo ON mo.id = t.outcome_id
       WHERE t.user_id = $1
       ORDER BY t.created_at DESC
       LIMIT 200`,
      [userId]
    ).catch((err) => { console.error('admin user trades query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT id, entry_type, direction, amount_kobo, balance_after_kobo, reference, created_at
       FROM public.wallet_ledger
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 200`,
      [userId]
    ).catch((err) => { console.error('admin user ledger query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT id, provider, reference, amount_kobo, status, created_at
       FROM public.deposits
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [userId]
    ).catch((err) => { console.error('admin user deposits query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT id, COALESCE(bank_name, bank_code, 'Bank') AS bank_name,
              COALESCE(account_number, account_number_masked, '') AS account_number,
              account_name, amount_kobo, fee_kobo,
              COALESCE(net_kobo, amount_kobo - fee_kobo) AS net_kobo,
              status, rejection_reason, created_at
       FROM public.withdrawals
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [userId]
    ).catch((err) => { console.error('admin user withdrawals query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT action, entity_type, entity_id, created_at
       FROM public.audit_logs
       WHERE actor_id = $1::uuid OR entity_id = $1::text
       ORDER BY created_at DESC
       LIMIT 30`,
      [userId]
    ).catch((err) => { console.error('admin user audit_logs query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT d.id, d.market_id, m.title AS market_title, d.reason, d.status, d.created_at
       FROM public.disputes d
       LEFT JOIN public.markets m ON m.id = d.market_id
       WHERE d.user_id = $1
       ORDER BY d.created_at DESC
       LIMIT 20`,
      [userId]
    ).catch((err) => { console.error('admin user disputes query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT id, title, category_slug, status, created_at
       FROM public.market_suggestions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [userId]
    ).catch((err) => { console.error('admin user suggestions query error:', err.message); return { rows: [] }; }),
  ]);

  const userRow = { ...userRes.rows[0] };

  res.json({
    user: userRow,
    positions: positionsRes.rows,
    trades: tradesRes.rows,
    ledger: ledgerRes.rows,
    deposits: depositsRes.rows,
    withdrawals: withdrawalsRes.rows,
    auditEvents: auditRes.rows,
    disputes: disputesRes.rows,
    suggestions: suggestionsRes.rows,
  });
});

adminRouter.get('/activity', requireAdmin(), async (_req, res) => {
  const [summaryRes, tradesRes, ledgerRes, depositsRes, withdrawalsRes, positionsRes, auditRes, disputesRes, suggestionsRes, supportRes] = await Promise.all([
    pool.query(
      `SELECT
         COALESCE((SELECT SUM(total_volume_kobo) FROM public.markets), 0)::bigint AS total_volume_kobo,
         COALESCE((SELECT COUNT(*) FROM public.trades), 0)::int AS total_orders,
         COALESCE((SELECT COUNT(DISTINCT user_id) FROM public.trades), 0)::int AS unique_participants,
         COALESCE((SELECT COUNT(*) FROM public.deposits WHERE status = 'PENDING'), 0)::int AS pending_deposits,
         COALESCE((SELECT COUNT(*) FROM public.withdrawals WHERE status = 'PENDING'), 0)::int AS pending_withdrawals`
    ).catch((err) => { console.error('admin activity summary query error:', err.message); return { rows: [{}] }; }),
    pool.query(
      `SELECT t.id, t.user_id, p.full_name AS user_name, p.email AS user_email,
              t.market_id, m.title AS market_title, mo.label AS outcome_label,
              t.side, t.shares, t.gross_amount_kobo AS gross_kobo, t.fee_kobo, t.net_amount_kobo AS net_kobo,
              t.created_at
       FROM public.trades t
       JOIN public.profiles p ON p.id = t.user_id
       JOIN public.markets m ON m.id = t.market_id
       JOIN public.market_outcomes mo ON mo.id = t.outcome_id
       ORDER BY t.created_at DESC
       LIMIT 250`
    ).catch((err) => { console.error('admin activity trades query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT wl.id, wl.user_id, p.full_name AS user_name, p.email AS user_email,
              wl.entry_type, wl.direction, wl.amount_kobo, wl.balance_after_kobo, wl.reference, wl.created_at
       FROM public.wallet_ledger wl
       JOIN public.profiles p ON p.id = wl.user_id
       ORDER BY wl.created_at DESC
       LIMIT 250`
    ).catch((err) => { console.error('admin activity ledger query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT d.id, d.user_id, p.full_name AS user_name, p.email AS user_email,
              d.provider, d.reference, d.amount_kobo, d.status, d.created_at
       FROM public.deposits d
       JOIN public.profiles p ON p.id = d.user_id
       ORDER BY d.created_at DESC
       LIMIT 100`
    ).catch((err) => { console.error('admin activity deposits query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT w.id, w.user_id, p.full_name AS user_name, p.email AS user_email,
              w.amount_kobo, w.fee_kobo, w.net_kobo, w.bank_name, w.account_number, w.account_name,
              w.reference, w.status, w.rejection_reason, w.admin_notes, w.bank_transfer_reference, w.payment_confirmed_at, w.reviewed_at, w.created_at, w.updated_at
       FROM public.withdrawals w
       JOIN public.profiles p ON p.id = w.user_id
       ORDER BY w.created_at DESC
       LIMIT 100`
    ).catch((err) => { console.error('admin activity withdrawals query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT mp.id, mp.user_id, p.full_name AS user_name, mp.market_id, m.title AS market_title,
              m.status AS market_status, mo.label AS outcome_label, mp.shares,
              mp.total_cost_kobo, mp.status AS position_status, mp.updated_at
       FROM public.market_positions mp
       JOIN public.profiles p ON p.id = mp.user_id
       JOIN public.markets m ON m.id = mp.market_id
       JOIN public.market_outcomes mo ON mo.id = mp.outcome_id
       ORDER BY mp.updated_at DESC
       LIMIT 300`
    ).catch((err) => { console.error('admin activity positions query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT al.id, al.actor_id, p.full_name AS actor_name, p.email AS actor_email,
              al.action, al.entity_type, al.entity_id, al.created_at
       FROM public.audit_logs al
       LEFT JOIN public.profiles p ON p.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 250`
    ).catch((err) => { console.error('admin activity audit query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT d.id, d.user_id, p.full_name AS user_name, d.market_id, m.title AS market_title,
              d.reason, d.status, d.resolution_notes, d.created_at
       FROM public.disputes d
       JOIN public.profiles p ON p.id = d.user_id
       LEFT JOIN public.markets m ON m.id = d.market_id
       ORDER BY d.created_at DESC
       LIMIT 50`
    ).catch((err) => { console.error('admin disputes query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT s.id, s.user_id, p.full_name AS student_name, s.title, s.category_slug, s.description, s.status, s.admin_notes, s.created_at
       FROM public.market_suggestions s
       JOIN public.profiles p ON p.id = s.user_id
       ORDER BY s.created_at DESC
       LIMIT 50`
    ).catch((err) => { console.error('admin suggestions query error:', err.message); return { rows: [] }; }),
    pool.query(
      `SELECT st.id, st.user_id, p.full_name AS user_name, p.email AS user_email, st.subject, st.category, st.message, st.status, st.created_at
       FROM public.support_tickets st
       JOIN public.profiles p ON p.id = st.user_id
       ORDER BY st.created_at DESC
       LIMIT 50`
    ).catch((err) => { console.error('admin support query error:', err.message); return { rows: [] }; }),
  ]);

  res.json({
    summary: summaryRes.rows[0] || {},
    trades: tradesRes.rows,
    ledger: ledgerRes.rows,
    deposits: depositsRes.rows,
    withdrawals: withdrawalsRes.rows,
    positions: positionsRes.rows,
    auditEvents: auditRes.rows,
    disputes: disputesRes.rows,
    suggestions: suggestionsRes.rows,
    supportTickets: supportRes.rows,
  });
});

adminRouter.patch('/users/:id/status', requireAdmin('MANAGE_USERS'), async (req, res) => {
  const schema = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'RESTRICTED', 'CLOSED']), reason: z.string().max(500).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'You cannot suspend your own account' });
    return;
  }

  const q = await pool.query(
    `UPDATE public.profiles
     SET status = $1,
         suspension_reason = CASE WHEN $1 = 'ACTIVE' THEN NULL ELSE $2 END,
         suspended_at = CASE WHEN $1 = 'ACTIVE' THEN NULL ELSE now() END,
         updated_at = now()
     WHERE id = $3
     RETURNING id, email, status`,
    [parsed.data.status, parsed.data.reason ?? null, req.params.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: `USER_STATUS_${parsed.data.status}`,
    entityType: 'PROFILE',
    entityId: String(req.params.id),
    afterState: parsed.data,
    ip: req.ip,
  });

  broadcastGlobalSync('USER_STATUS_UPDATED');
  res.json({ user: q.rows[0] });
});

// ----------------------------------------------------------------------------
// MARKET STUDIO (LMSR Market Creation & Lifecycle)
// ----------------------------------------------------------------------------
const createMarketSchema = z.object({
  title: z.string().min(8).max(200),
  description: z.string().max(2000).default(''),
  categorySlug: z.string().min(2).max(60),
  marketType: z.enum(['BINARY', 'MULTI_OUTCOME', 'ELECTION', 'SPORTS']).default('BINARY'),
  liquidityB: z.number().min(10).max(100_000).default(150),
  feeBps: z.number().int().min(0).max(1000).default(200),
  maxPositionShares: z.number().positive().default(5000),
  maxExposureKobo: z.number().int().positive().default(50_000_000),
  closesAt: z.string().datetime(),
  resolutionDeadline: z.string().datetime().optional(),
  resolutionCriteria: z.string().min(10),
  resolutionSource: z.string().min(3),
  status: z.enum(['OPEN', 'COMING_SOON', 'PAUSED']).optional(),
  scheduledOpenAt: z.string().datetime().optional(),
  metadata: z.record(z.unknown()).optional(),
  outcomes: z
    .array(
      z.object({
        code: z.string().min(1).max(32),
        label: z.string().min(1).max(100),
        initialProbability: z.number().gt(0).lt(1),
        imageUrl: z.string().url().optional(),
      })
    )
    .min(2)
    .max(20),
});

adminRouter.post('/markets', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const parsed = createMarketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid market configuration', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  if (new Date(d.closesAt) <= new Date()) {
    res.status(400).json({ error: 'Closing time must be in the future' });
    return;
  }

  const probs = d.outcomes.map((o) => o.initialProbability);
  let initialQs: string[];
  try {
    initialQs = seedQuantitiesFromProbabilities(probs, d.liquidityB);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
    return;
  }

  const actualPrices = lmsrPrices(initialQs, d.liquidityB);

  const initStatus = d.scheduledOpenAt && new Date(d.scheduledOpenAt) > new Date() ? 'COMING_SOON' : (d.status || 'OPEN');
  const metaPayload = Object.assign({}, d.metadata ?? {}, d.scheduledOpenAt ? { scheduledOpenAt: d.scheduledOpenAt } : {});
  const market = await withTransaction(async (client) => {
    const mIns = await client.query<{ id: string }>(
      `INSERT INTO public.markets
        (category_slug, market_type, title, description, status, liquidity_b, fee_bps,
         settlement_value_kobo, max_position_shares, max_exposure_kobo, closes_at, resolution_deadline,
         resolution_criteria, resolution_source, metadata, created_by)
       VALUES ($1, $2, $3, $4, $15, $5, $6, 10000, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        d.categorySlug,
        d.marketType,
        d.title,
        d.description,
        d.liquidityB,
        d.feeBps,
        d.maxPositionShares,
        d.maxExposureKobo,
        d.closesAt,
        d.resolutionDeadline ?? null,
        d.resolutionCriteria,
        d.resolutionSource,
        JSON.stringify(metaPayload),
        req.user!.id,
        initStatus,
      ]
    );
    const created = mIns.rows[0];

    for (let i = 0; i < d.outcomes.length; i++) {
      const o = d.outcomes[i];
      const oIns = await client.query<{ id: string }>(
        `INSERT INTO public.market_outcomes (market_id, outcome_index, code, label, image_url, net_shares, initial_q)
         VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id`,
        [created.id, i, o.code.toUpperCase(), o.label, o.imageUrl ?? null, initialQs[i]]
      );
      const odds = calculateOutcomeOdds(actualPrices[i], 100);
      await client.query(
        `INSERT INTO public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
         VALUES ($1, $2, $3, $4, $5)`,
        [created.id, oIns.rows[0].id, actualPrices[i], actualPrices[i], odds.decimalOdds]
      );
    }
    return created;
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'CREATE_MARKET',
    entityType: 'MARKET',
    entityId: market.id,
    afterState: { title: d.title, marketType: d.marketType, liquidityB: d.liquidityB },
    ip: req.ip,
  });

  broadcastGlobalSync('MARKET_CREATED', market.id);
  res.status(201).json({ market });
});

adminRouter.post('/markets/bulk', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const bulkSchema = z.object({
    markets: z.array(createMarketSchema).min(1).max(15),
  });
  const parsed = bulkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk market configuration', details: parsed.error.flatten() });
    return;
  }
  const now = new Date();
  for (const m of parsed.data.markets) {
    if (new Date(m.closesAt) <= now) {
      res.status(400).json({ error: `Closing time must be in the future for "${m.title}"` });
      return;
    }
  }

  const createdMarkets = await withTransaction(async (client) => {
    const out: Array<Record<string, unknown>> = [];
    for (const d of parsed.data.markets) {
      const probs = d.outcomes.map((o) => o.initialProbability);
      const initialQs = seedQuantitiesFromProbabilities(probs, d.liquidityB);
      const actualPrices = lmsrPrices(initialQs, d.liquidityB);
      const mIns = await client.query<{ id: string }>(
        `INSERT INTO public.markets
          (category_slug, market_type, title, description, status, liquidity_b, fee_bps,
           settlement_value_kobo, max_position_shares, max_exposure_kobo, closes_at, resolution_deadline,
           resolution_criteria, resolution_source, metadata, created_by)
         VALUES ($1, $2, $3, $4, 'OPEN', $5, $6, 10000, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          d.categorySlug,
          d.marketType,
          d.title,
          d.description,
          d.liquidityB,
          d.feeBps,
          d.maxPositionShares,
          d.maxExposureKobo,
          d.closesAt,
          d.resolutionDeadline ?? null,
          d.resolutionCriteria,
          d.resolutionSource,
          JSON.stringify(d.metadata ?? {}),
          req.user!.id,
        ]
      );
      const created = mIns.rows[0];
      for (let i = 0; i < d.outcomes.length; i++) {
        const o = d.outcomes[i];
        const oIns = await client.query<{ id: string }>(
          `INSERT INTO public.market_outcomes (market_id, outcome_index, code, label, image_url, net_shares, initial_q)
           VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id`,
          [created.id, i, o.code.toUpperCase(), o.label, o.imageUrl ?? null, initialQs[i]]
        );
        const odds = calculateOutcomeOdds(actualPrices[i], 100);
        await client.query(
          `INSERT INTO public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
           VALUES ($1, $2, $3, $4, $5)`,
          [created.id, oIns.rows[0].id, actualPrices[i], actualPrices[i], odds.decimalOdds]
        );
      }
      out.push(created);
    }
    return out;
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'CREATE_MARKETS_BULK',
    entityType: 'MARKET',
    entityId: String(createdMarkets[0]?.id || 'bulk'),
    afterState: { count: createdMarkets.length },
    ip: req.ip,
  });

  broadcastGlobalSync('MARKET_CREATED');
  res.status(201).json({ markets: createdMarkets, count: createdMarkets.length });
});

adminRouter.patch('/markets/:id/status', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const schema = z.object({
    status: z.enum(['OPEN', 'SUSPENDED', 'CLOSED', 'PENDING_RESOLUTION']),
    reason: z.string().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update' });
    return;
  }

  const q = await pool.query(
    `UPDATE public.markets SET status = $1, suspension_reason = $2, updated_at = now()
     WHERE id = $3 AND status NOT IN ('RESOLVED', 'CANCELLED')
     RETURNING id, status`,
    [parsed.data.status, parsed.data.reason ?? null, req.params.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Market not found or already settled' });
    return;
  }

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: `MARKET_STATUS_${parsed.data.status}`,
    entityType: 'MARKET',
    entityId: String(req.params.id),
    afterState: parsed.data,
    ip: req.ip,
  });

  broadcastGlobalSync('MARKET_STATUS', String(req.params.id));
  res.json({ market: q.rows[0] });
});

adminRouter.patch('/markets/:id', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const schema = z.object({
    title: z.string().min(4).max(200).optional(),
    description: z.string().min(4).max(3000).optional(),
    categorySlug: z.string().min(2).max(60).optional(),
    college: z.string().max(120).optional(),
    closesAt: z.string().optional(),
    resolutionCriteria: z.string().max(2000).optional(),
    resolutionSource: z.string().max(400).optional(),
    status: z.enum(['OPEN', 'SUSPENDED', 'CLOSED', 'PENDING_RESOLUTION']).optional(),
    outcomeProbabilities: z.array(z.number().min(0.01).max(0.99)).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid market edit payload', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const marketId = String(req.params.id);

  await withTransaction(async (client) => {
    const mRes = await client.query<{ liquidity_b: string }>(
      `SELECT liquidity_b FROM public.markets WHERE id = $1 FOR UPDATE`,
      [marketId]
    );
    if (!mRes.rowCount) {
      throw Object.assign(new Error('Market not found'), { status: 404 });
    }
    const b = mRes.rows[0].liquidity_b;

    await client.query(
      `UPDATE public.markets
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           category_slug = COALESCE($3, category_slug),
           closes_at = COALESCE($4::timestamptz, closes_at),
           resolution_criteria = COALESCE($5, resolution_criteria),
           resolution_source = COALESCE($6, resolution_source),
           status = COALESCE($7, status),
           metadata = CASE WHEN $8::text IS NOT NULL THEN jsonb_set(COALESCE(metadata, '{}'::jsonb), '{college}', to_jsonb($8::text), true) ELSE metadata END,
           updated_at = now()
       WHERE id = $9`,
      [
        d.title ?? null,
        d.description ?? null,
        d.categorySlug ?? null,
        d.closesAt ?? null,
        d.resolutionCriteria ?? null,
        d.resolutionSource ?? null,
        d.status ?? null,
        d.college ?? null,
        marketId,
      ]
    );

    if (d.outcomeProbabilities && d.outcomeProbabilities.length >= 2) {
      const oRes = await client.query<{ id: string; outcome_index: number }>(
        `SELECT id, outcome_index FROM public.market_outcomes WHERE market_id = $1 ORDER BY outcome_index ASC FOR UPDATE`,
        [marketId]
      );
      if (oRes.rows.length === d.outcomeProbabilities.length) {
        const seededQ = seedQuantitiesFromProbabilities(d.outcomeProbabilities, b);
        const prices = lmsrPrices(seededQ, b);
        for (let i = 0; i < oRes.rows.length; i++) {
          const oid = oRes.rows[i].id;
          const p = prices[i];
          const odds = calculateOutcomeOdds(p).decimalOdds;
          const prevRes = await client.query<{ price: string; probability: string }>(
            `SELECT price, probability FROM public.market_prices WHERE outcome_id = $1`,
            [oid]
          );
          const prevP = Number(prevRes.rows[0]?.price ?? p);
          const prevProb = Number(prevRes.rows[0]?.probability ?? p);
          await client.query(`UPDATE public.market_outcomes SET net_shares = $1 WHERE id = $2`, [seededQ[i], oid]);
          await client.query(
            `UPDATE public.market_prices SET price = $1, probability = $2, decimal_odds = $3, updated_at = now() WHERE outcome_id = $4`,
            [p, p, odds, oid]
          );
          await client.query(
            `INSERT INTO public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [marketId, oid, prevP, p, prevProb, p]
          );
        }
      }
    }
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'MARKET_EDITED',
    entityType: 'MARKET',
    entityId: marketId,
    afterState: d,
    ip: req.ip,
  });

  broadcastGlobalSync('MARKET_EDITED', marketId);
  res.json({ ok: true });
});

adminRouter.delete('/markets/:id', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const marketId = String(req.params.id);
  const posRes = await pool.query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM public.market_positions WHERE market_id = $1 AND status = 'OPEN' AND shares > 0`,
    [marketId]
  );
  if ((posRes.rows[0]?.cnt ?? 0) > 0) {
    res.status(409).json({ error: 'Cannot delete a market with open unsettled positions. Void or resolve it first.' });
    return;
  }
  await pool.query(`DELETE FROM public.markets WHERE id = $1`, [marketId]);
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'MARKET_DELETED',
    entityType: 'MARKET',
    entityId: marketId,
    ip: req.ip,
  });
  broadcastGlobalSync('MARKET_DELETED', marketId);
  res.json({ ok: true });
});

adminRouter.post('/notifications', requireAdmin('MANAGE_ANNOUNCEMENTS'), async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(160),
    message: z.string().trim().min(2).max(1500),
    type: z.string().max(40).default('ANNOUNCEMENT'),
    targetAudience: z.enum(['ALL', 'COLLEGE', 'ACTIVE_TRADERS']).default('ALL'),
    targetCollege: z.string().max(100).optional(),
    sendPush: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notification payload' });
    return;
  }
  const { title, message, type, targetAudience, targetCollege, sendPush } = parsed.data;
  let ins;
  if (targetAudience === 'COLLEGE' && targetCollege?.trim()) {
    ins = await pool.query<{ user_id: string }>(
      `INSERT INTO public.notifications (user_id, title, message, type)
       SELECT id, $1, $2, $3 FROM public.profiles
       WHERE status <> 'CLOSED' AND lower(COALESCE(campus, '')) = lower($4)
       RETURNING user_id`,
      [title, message, type, targetCollege.trim()]
    );
  } else if (targetAudience === 'ACTIVE_TRADERS') {
    ins = await pool.query<{ user_id: string }>(
      `INSERT INTO public.notifications (user_id, title, message, type)
       SELECT DISTINCT p.id, $1, $2, $3 FROM public.profiles p
       JOIN public.trades t ON t.user_id = p.id
       WHERE p.status <> 'CLOSED'
       RETURNING user_id`,
      [title, message, type]
    );
  } else {
    ins = await pool.query<{ user_id: string }>(
      `INSERT INTO public.notifications (user_id, title, message, type)
       SELECT id, $1, $2, $3 FROM public.profiles WHERE status <> 'CLOSED'
       RETURNING user_id`,
      [title, message, type]
    );
  }
  const userIds = ins.rows.map((r) => r.user_id);
  if (sendPush || type.toUpperCase() === 'URGENT') {
    void sendUserPushNotification(userIds, {
      title,
      body: message.slice(0, 180),
      tag: `broadcast-${Date.now()}`,
      url: '/?page=notifications',
    });
  }
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'NOTIFICATION_BROADCAST',
    entityType: 'NOTIFICATION',
    afterState: { title, targetAudience, targetCollege, recipients: ins.rowCount },
    ip: req.ip,
  });
  broadcastGlobalSync('NOTIFICATION_PUSHED');
  res.status(201).json({ ok: true, recipients: ins.rowCount });
});

// ----------------------------------------------------------------------------
// WITHDRAWAL APPROVAL & AUTO-APPROVAL WINDOW SETTINGS
// ----------------------------------------------------------------------------
adminRouter.get('/withdrawal-settings', requireAdmin('MANAGE_FINANCE'), async (_req, res) => {
  const q = await pool.query<{ value: { mode?: string } }>(
    `SELECT value FROM public.system_settings WHERE key = 'withdrawal_approval_mode' LIMIT 1`
  ).catch(() => ({ rowCount: 0, rows: [] as Array<{ value: { mode?: string } }> }));
  const mode = q.rows[0]?.value?.mode === 'MANUAL' ? 'MANUAL' : 'SQUAD_AUTO';
  res.json({ mode, autoUntil: null, manualOnly: mode === 'MANUAL' });
});

adminRouter.put('/withdrawal-settings', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const rawMode = String((req.body as any)?.mode || '').toUpperCase();
  const mode = rawMode === 'MANUAL' ? 'MANUAL' : 'SQUAD_AUTO';
  const payload = { mode, autoUntil: null, manualOnly: mode === 'MANUAL' };
  await pool.query(
    `INSERT INTO public.system_settings (key, value, updated_by, updated_at)
     VALUES ('withdrawal_approval_mode', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [JSON.stringify({ mode, autoUntil: null }), req.user!.id]
  ).catch(() => {});
  res.json(payload);
});

adminRouter.post('/withdrawal-settings', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const rawMode = String((req.body as any)?.mode || '').toUpperCase();
  const mode = rawMode === 'MANUAL' ? 'MANUAL' : 'SQUAD_AUTO';
  const payload = { mode, autoUntil: null, manualOnly: mode === 'MANUAL' };
  await pool.query(
    `INSERT INTO public.system_settings (key, value, updated_by, updated_at)
     VALUES ('withdrawal_approval_mode', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [JSON.stringify({ mode, autoUntil: null }), req.user!.id]
  ).catch(() => {});
  res.json(payload);
});

adminRouter.get('/withdrawals', requireAdmin('MANAGE_FINANCE'), async (_req, res) => {
  const q = await pool.query(
    `SELECT w.*, p.full_name AS user_name, p.email AS user_email
     FROM public.withdrawals w
     JOIN public.profiles p ON p.id = w.user_id
     ORDER BY w.created_at DESC
     LIMIT 100`
  );
  res.json({ withdrawals: q.rows });
});

async function processAdminWithdrawalDecision(params: {
  withdrawalId: string;
  decision: 'APPROVE' | 'REJECT' | 'COMPLETE';
  reason?: string;
  bankTransferReference?: string;
  notes?: string;
  actorId: string;
  actorRoles: string[];
  ip?: string;
}) {
  const { withdrawalId, decision, reason, bankTransferReference, notes, actorId, actorRoles, ip } = params;
  const trimmedRef = String(bankTransferReference || '').trim();
  if (decision === 'COMPLETE' && trimmedRef.length < 3) {
    throw Object.assign(new Error('Enter a valid bank transaction reference (at least 3 characters) to confirm payment.'), { status: 400 });
  }

  const updated = await withTransaction(async (client) => {
    const wRes = await client.query<{
      id: string;
      user_id: string;
      amount_kobo: string;
      fee_kobo: string;
      net_kobo: string;
      bank_name: string;
      account_number: string;
      account_name: string;
      reference: string;
      status: string;
    }>(
      `SELECT id, user_id, amount_kobo, fee_kobo, net_kobo, bank_name, account_number, account_name, reference, status
       FROM public.withdrawals WHERE id::text = $1 OR reference = $1 FOR UPDATE`,
      [withdrawalId]
    );
    if (!wRes.rowCount) throw Object.assign(new Error('Withdrawal not found'), { status: 404 });
    const w = wRes.rows[0];

    if (decision === 'APPROVE' && w.status !== 'PENDING') {
      throw Object.assign(new Error(`Withdrawal is already ${w.status}`), { status: 409 });
    }
    if (decision === 'COMPLETE' && !['PENDING', 'APPROVED'].includes(w.status)) {
      throw Object.assign(new Error(`Withdrawal is already ${w.status}`), { status: 409 });
    }
    if (decision === 'REJECT' && !['PENDING', 'APPROVED'].includes(w.status)) {
      throw Object.assign(new Error(`Withdrawal is already ${w.status}`), { status: 409 });
    }

    const nextStatus = decision === 'APPROVE' ? 'APPROVED' : decision === 'COMPLETE' ? 'COMPLETED' : 'REJECTED';
    if (decision === 'COMPLETE') {
      await client.query(
        `UPDATE public.withdrawals
         SET status = 'COMPLETED',
             reviewed_by = COALESCE(reviewed_by, $1),
             reviewed_at = COALESCE(reviewed_at, now()),
             bank_transfer_reference = $2,
             payment_confirmed_by = $1,
             payment_confirmed_at = now(),
             admin_notes = COALESCE($3, admin_notes),
             updated_at = now()
         WHERE id = $4`,
        [actorId, trimmedRef, notes ?? null, w.id]
      );
      if (Number(w.fee_kobo || 0) > 0) {
        await postCreatorWalletEntry({
          client,
          sourceType: 'WITHDRAWAL_FEE',
          direction: 'CREDIT',
          amountKobo: Number(w.fee_kobo),
          reference: w.reference,
          userId: w.user_id,
          idempotencyKey: `cw_wdfee:${w.id}`,
          metadata: { withdrawalId: w.id, bankTransferReference: trimmedRef },
        });
      }
    } else {
      await client.query(
        `UPDATE public.withdrawals
         SET status = $1, reviewed_by = $2, reviewed_at = now(), rejection_reason = $3, admin_notes = COALESCE($4, admin_notes), updated_at = now()
         WHERE id = $5`,
        [nextStatus, actorId, reason ?? null, notes ?? null, w.id]
      );
    }

    if (decision === 'REJECT') {
      await postLedgerEntry({
        client,
        userId: w.user_id,
        entryType: 'WITHDRAWAL_RELEASE',
        direction: 'CREDIT',
        amountKobo: Number(w.amount_kobo),
        reference: w.reference,
        idempotencyKey: `wd_reject:${w.id}`,
        metadata: { reason: reason ?? 'Admin rejected withdrawal' },
      });
    }

    const notifTitle =
      decision === 'COMPLETE'
        ? 'Withdrawal Completed'
        : decision === 'APPROVE'
          ? 'Withdrawal Approved'
          : 'Withdrawal Rejected & Refunded';
    const notifMsg =
      decision === 'COMPLETE'
        ? `Your bank transfer of ₦${(Number(w.net_kobo || w.amount_kobo) / 100).toLocaleString('en-NG')} has been sent (Bank Ref: ${trimmedRef}).`
        : decision === 'APPROVE'
          ? `Your withdrawal ${w.reference} has been approved and is queued for manual bank transfer.`
          : `Your withdrawal ${w.reference} was rejected and ₦${(Number(w.amount_kobo) / 100).toLocaleString('en-NG')} was refunded to your wallet.`;

    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type)
       VALUES ($1, $2, $3, 'WITHDRAWAL')`,
      [w.user_id, notifTitle, notifMsg]
    );
    return { ...w, nextStatus };
  });

  await logAudit({
    actorId,
    actorRoles,
    action: `WITHDRAWAL_${decision}`,
    entityType: 'WITHDRAWAL',
    entityId: withdrawalId,
    afterState: { decision, reason, bankTransferReference: trimmedRef || undefined, notes },
    ip,
  });

  broadcastGlobalSync('WITHDRAWAL_UPDATED');
  if (updated.nextStatus === 'COMPLETED' || updated.nextStatus === 'REJECTED') {
    const netNgn = Math.round(Number(updated.net_kobo || updated.amount_kobo) / 100);
    void sendUserPushNotification([updated.user_id], {
      title: updated.nextStatus === 'COMPLETED' ? 'Withdrawal Completed' : 'Withdrawal Rejected & Refunded',
      body: updated.nextStatus === 'COMPLETED'
        ? `₦${netNgn.toLocaleString('en-NG')} has been sent to ${updated.bank_name} (Ref: ${trimmedRef || updated.reference}).`
        : `Your ₦${netNgn.toLocaleString('en-NG')} withdrawal was rejected and refunded to your wallet.`,
      tag: `wd-user-${updated.reference}`,
      url: '/?page=transactions',
    });
  }
  pool.query<{ email: string; full_name: string }>(`SELECT email, full_name FROM public.profiles WHERE id = $1 LIMIT 1`, [updated.user_id])
    .then((u) => {
      if (u.rows[0]?.email) {
        void sendWithdrawalEmail({
          userId: updated.user_id,
          to: u.rows[0].email,
          fullName: u.rows[0].full_name || 'Member',
          status: updated.nextStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED',
          amountKobo: Number(updated.amount_kobo),
          feeKobo: Number(updated.fee_kobo || 0),
          netKobo: Number(updated.net_kobo || updated.amount_kobo),
          bankName: updated.bank_name,
          accountNumber: updated.account_number,
          reference: trimmedRef || updated.reference,
          reason,
        });
      }
    })
    .catch(() => {});

  return {
    ok: true,
    withdrawal: {
      id: updated.id,
      status: updated.nextStatus,
      bankTransferReference: trimmedRef || undefined,
    },
  };
}

adminRouter.patch('/withdrawals/:id', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const schema = z.object({
    decision: z.enum(['APPROVE', 'REJECT', 'COMPLETE']),
    reason: z.string().max(400).optional(),
    bankTransferReference: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid withdrawal decision' });
    return;
  }
  const out = await processAdminWithdrawalDecision({
    withdrawalId: String(req.params.id),
    decision: parsed.data.decision,
    reason: parsed.data.reason,
    bankTransferReference: parsed.data.bankTransferReference,
    notes: parsed.data.notes,
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    ip: req.ip,
  });
  res.json(out);
});

adminRouter.post('/withdrawals/:id/confirm-payment', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const schema = z.object({
    bankTransferReference: z.string().trim().min(3).max(120),
    notes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid bank transaction reference (at least 3 characters)' });
    return;
  }
  const out = await processAdminWithdrawalDecision({
    withdrawalId: String(req.params.id),
    decision: 'COMPLETE',
    bankTransferReference: parsed.data.bankTransferReference,
    notes: parsed.data.notes,
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    ip: req.ip,
  });
  res.json(out);
});

adminRouter.post('/deposits/:id/verify', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const key = String(req.params.id || '').trim();
  const depLookup = await pool.query<{ id: string; user_id: string; reference: string; amount_kobo: string; status: string }>(
    `SELECT id, user_id, reference, amount_kobo, status
     FROM public.deposits
     WHERE id::text = $1 OR reference = $1
     LIMIT 1`,
    [key]
  );
  if (!depLookup.rowCount) {
    res.status(404).json({ error: 'Deposit not found' });
    return;
  }
  const dep = depLookup.rows[0];
  if (dep.status === 'COMPLETED') {
    res.json({ ok: true, status: 'COMPLETED', alreadyCredited: true, reference: dep.reference });
    return;
  }

  const verified = await verifySquadTransaction(dep.reference);
  if (!verified.verified) {
    const psStatus = String(verified.status || 'unknown').toLowerCase();
    const isPending = ['pending', 'ongoing', 'processing', 'queued'].includes(psStatus);
    if (!isPending && dep.status === 'PENDING') {
      await pool.query(`UPDATE public.deposits SET status = 'FAILED', updated_at = now() WHERE id = $1`, [dep.id]);
      broadcastGlobalSync('WALLET_UPDATED');
    }
    res.json({
      ok: false,
      status: isPending ? 'PENDING' : 'FAILED',
      paystackStatus: psStatus,
      reference: dep.reference,
      message: isPending ? 'SquadCo still shows this deposit as pending.' : `SquadCo status: ${psStatus}. Marked as failed.`,
    });
    return;
  }

  await withTransaction(async (client) => {
    const locked = await client.query<{ id: string; user_id: string; amount_kobo: string; status: string }>(
      `SELECT id, user_id, amount_kobo, status FROM public.deposits WHERE id = $1 FOR UPDATE`,
      [dep.id]
    );
    const row = locked.rows[0];
    if (!row || row.status === 'COMPLETED') return;
    await client.query(`UPDATE public.deposits SET status = 'COMPLETED', verified_at = now(), updated_at = now() WHERE id = $1`, [row.id]);
    await postLedgerEntry({
      client,
      userId: row.user_id,
      entryType: 'DEPOSIT',
      direction: 'CREDIT',
      amountKobo: verified.amountKobo,
      reference: dep.reference,
      idempotencyKey: `squad:${dep.reference}`,
    });
    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type)
       VALUES ($1, 'Deposit Confirmed', $2, 'DEPOSIT')`,
      [row.user_id, `₦${(verified.amountKobo / 100).toLocaleString()} credited to your wallet.`]
    );
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'DEPOSIT_ADMIN_VERIFIED',
    entityType: 'DEPOSIT',
    entityId: dep.id,
    afterState: { reference: dep.reference, amountKobo: verified.amountKobo },
    ip: req.ip,
  });
  broadcastGlobalSync('WALLET_UPDATED');
  res.json({ ok: true, status: 'COMPLETED', reference: dep.reference });
});

adminRouter.patch('/deposits/:id', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const schema = z.object({ decision: z.enum(['APPROVE', 'REJECT']), reason: z.string().max(400).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid deposit decision' });
    return;
  }
  const key = String(req.params.id || '').trim();
  const { decision, reason } = parsed.data;

  const updated = await withTransaction(async (client) => {
    const depRes = await client.query<{ id: string; user_id: string; reference: string; amount_kobo: string; status: string }>(
      `SELECT id, user_id, reference, amount_kobo, status FROM public.deposits WHERE id::text = $1 OR reference = $1 FOR UPDATE`,
      [key]
    );
    if (!depRes.rowCount) throw Object.assign(new Error('Deposit not found'), { status: 404 });
    const d = depRes.rows[0];
    if (d.status !== 'PENDING') throw Object.assign(new Error(`Deposit is already ${d.status}`), { status: 409 });

    const nextStatus = decision === 'APPROVE' ? 'COMPLETED' : 'FAILED';
    await client.query(`UPDATE public.deposits SET status = $1, verified_at = CASE WHEN $1 = 'COMPLETED' THEN now() ELSE verified_at END, updated_at = now() WHERE id = $2`, [nextStatus, d.id]);
    if (decision === 'APPROVE') {
      await postLedgerEntry({
        client,
        userId: d.user_id,
        entryType: 'DEPOSIT',
        direction: 'CREDIT',
        amountKobo: Number(d.amount_kobo),
        reference: d.reference,
        idempotencyKey: `admin_dep:${d.id}`,
        metadata: { approvedBy: req.user!.id, reason: reason ?? 'Admin approved deposit' },
      });
    }
    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type) VALUES ($1, $2, $3, 'DEPOSIT')`,
      [
        d.user_id,
        decision === 'APPROVE' ? 'Deposit Approved' : 'Deposit Marked Failed',
        decision === 'APPROVE'
          ? `Your deposit ${d.reference} (₦${(Number(d.amount_kobo) / 100).toLocaleString()}) has been credited.`
          : `Your deposit ${d.reference} was marked failed${reason ? ': ' + reason : '.'}`,
      ]
    );
    return { ...d, status: nextStatus };
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: `DEPOSIT_${decision}`,
    entityType: 'DEPOSIT',
    entityId: updated.id,
    afterState: { decision, reason, status: updated.status },
    ip: req.ip,
  });
  broadcastGlobalSync('WALLET_UPDATED');
  res.json({ ok: true, deposit: { id: updated.id, reference: updated.reference, status: updated.status } });
});

adminRouter.delete('/transactions/:kind/:id', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const kind = String(req.params.kind || '').toLowerCase();
  const key = String(req.params.id || '').trim();
  if (!key) {
    res.status(400).json({ error: 'Transaction ID is required' });
    return;
  }

  let deletedId: string | null = null;
  if (kind === 'deposit') {
    const r = await pool.query<{ id: string }>(
      `DELETE FROM public.deposits WHERE id::text = $1 OR reference = $1 RETURNING id`,
      [key]
    );
    deletedId = r.rows[0]?.id ?? null;
  } else if (kind === 'withdrawal') {
    const r = await pool.query<{ id: string }>(
      `DELETE FROM public.withdrawals WHERE id::text = $1 OR reference = $1 RETURNING id`,
      [key]
    );
    deletedId = r.rows[0]?.id ?? null;
  } else if (kind === 'ledger') {
    const r = await pool.query<{ id: string }>(
      `DELETE FROM public.wallet_ledger WHERE id::text = $1 OR reference = $1 RETURNING id`,
      [key]
    );
    deletedId = r.rows[0]?.id ?? null;
  } else if (kind === 'trade') {
    const r = await pool.query<{ id: string }>(
      `DELETE FROM public.trades WHERE id::text = $1 RETURNING id`,
      [key]
    );
    deletedId = r.rows[0]?.id ?? null;
  } else {
    res.status(400).json({ error: 'Invalid transaction type' });
    return;
  }

  if (!deletedId) {
    res.status(404).json({ error: 'Transaction not found' });
    return;
  }

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: `DELETE_${kind.toUpperCase()}_TX`,
    entityType: kind.toUpperCase(),
    entityId: deletedId,
    ip: req.ip,
  });
  broadcastGlobalSync('WALLET_UPDATED');
  res.json({ ok: true, deletedId, kind });
});

// ----------------------------------------------------------------------------
// MAKER-CHECKER SETTLEMENT
// ----------------------------------------------------------------------------
adminRouter.post('/markets/:id/propose-resolution', requireAdmin('RESOLVE_MARKETS'), async (req, res) => {
  const schema = z.object({
    action: z.enum(['RESOLVE', 'CANCEL_VOID']),
    winningOutcomeId: z.string().uuid().optional(),
    officialSourceUrl: z.string().url().optional(),
    evidenceNotes: z.string().trim().min(1).max(2000).default('Published from Admin Console'),
    immediate: z.boolean().optional().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resolution proposal' });
    return;
  }
  if (parsed.data.action === 'RESOLVE' && !parsed.data.winningOutcomeId) {
    res.status(400).json({ error: 'winningOutcomeId is required for RESOLVE' });
    return;
  }

  const marketId = String(req.params.id);
  const canSettleNow =
    parsed.data.immediate !== false &&
    (req.user!.isSuperAdmin || req.user!.permissions.has('APPROVE_SETTLEMENT'));

  const { resolution, settlement } = await withTransaction(async (client) => {
    const mRes = await client.query<{ status: string }>(
      `SELECT status FROM public.markets WHERE id = $1 FOR UPDATE`,
      [marketId]
    );
    if (!mRes.rowCount) {
      throw Object.assign(new Error('Market not found'), { status: 404 });
    }
    if (mRes.rows[0].status === 'RESOLVED' || mRes.rows[0].status === 'CANCELLED') {
      throw Object.assign(new Error(`Market is already ${mRes.rows[0].status}`), { status: 409 });
    }

    if (parsed.data.action === 'RESOLVE') {
      const oRes = await client.query(
        `SELECT id FROM public.market_outcomes WHERE id = $1 AND market_id = $2`,
        [parsed.data.winningOutcomeId, marketId]
      );
      if (!oRes.rowCount) {
        throw Object.assign(new Error('winningOutcomeId does not belong to this market'), { status: 400 });
      }
    }

    await client.query(
      `UPDATE public.markets SET status = 'PENDING_RESOLUTION', updated_at = now()
       WHERE id = $1`,
      [marketId]
    );

    const rIns = await client.query(
      `INSERT INTO public.market_resolutions
        (market_id, proposed_outcome_id, resolution_action, official_source_url, evidence_notes, proposed_by, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING_VERIFICATION')
       ON CONFLICT (market_id) DO UPDATE
         SET proposed_outcome_id = excluded.proposed_outcome_id,
             resolution_action = excluded.resolution_action,
             official_source_url = excluded.official_source_url,
             evidence_notes = excluded.evidence_notes,
             proposed_by = excluded.proposed_by,
             proposed_at = now(),
             status = 'PENDING_VERIFICATION'
       RETURNING *`,
      [
        marketId,
        parsed.data.winningOutcomeId ?? null,
        parsed.data.action,
        parsed.data.officialSourceUrl ?? null,
        parsed.data.evidenceNotes,
        req.user!.id,
      ]
    );

    let settledResult: { settledPositions: number; totalPayoutKobo: number } | null = null;
    if (canSettleNow) {
      settledResult = await executeMarketSettlement({
        client,
        marketId,
        approverId: req.user!.id,
      });
    }

    return { resolution: rIns.rows[0], settlement: settledResult };
  });

  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: settlement ? 'APPROVE_AND_SETTLE_MARKET' : 'PROPOSE_SETTLEMENT',
    entityType: 'MARKET',
    entityId: marketId,
    afterState: settlement ? { ...parsed.data, settlement } : parsed.data,
    ip: req.ip,
  });

  broadcastGlobalSync(settlement ? 'MARKET_SETTLED' : 'MARKET_STATUS', marketId);
  res.status(201).json({ ok: true, resolution, settlement });
});

adminRouter.post('/markets/:id/approve-settlement', requireAdmin('APPROVE_SETTLEMENT'), async (req, res) => {
  try {
    const result = await withTransaction((client) =>
      executeMarketSettlement({
        client,
        marketId: String(req.params.id),
        approverId: req.user!.id,
      })
    );

    await logAudit({
      actorId: req.user!.id,
      actorRoles: req.user!.roles,
      action: 'APPROVE_AND_SETTLE_MARKET',
      entityType: 'MARKET',
      entityId: String(req.params.id),
      afterState: result,
      ip: req.ip,
    });

    broadcastGlobalSync('MARKET_SETTLED', String(req.params.id));
    res.json({ ok: true, settlement: result });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Settlement failed' });
  }
});

// ----------------------------------------------------------------------------
// AUDIT LOGS & SUGGESTIONS REVIEW
// ----------------------------------------------------------------------------
adminRouter.get('/audit-logs', requireAdmin('VIEW_AUDIT_LOGS'), async (_req, res) => {
  const q = await pool.query(
    `SELECT al.*, p.email AS actor_email, p.full_name AS actor_name
     FROM public.audit_logs al
     LEFT JOIN public.profiles p ON p.id = al.actor_id
     ORDER BY al.created_at DESC LIMIT 200`
  );
  res.json({ logs: q.rows });
});

adminRouter.get('/suggestions', requireAdmin('MANAGE_MARKETS'), async (_req, res) => {
  const q = await pool.query(
    `SELECT s.*, p.full_name AS student_name
     FROM public.market_suggestions s
     JOIN public.profiles p ON p.id = s.user_id
     ORDER BY s.created_at DESC LIMIT 100`
  );
  res.json({ suggestions: q.rows });
});

adminRouter.patch('/suggestions/:id', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const schema = z.object({
    status: z.enum(['PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'CONVERTED']),
    adminNotes: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid suggestion status' });
    return;
  }

  const q = await pool.query(
    `UPDATE public.market_suggestions
     SET status = $1, admin_notes = $2, reviewed_by = $3, updated_at = now()
     WHERE id = $4 RETURNING *`,
    [parsed.data.status, parsed.data.adminNotes ?? null, req.user!.id, req.params.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Suggestion not found' });
    return;
  }

  const sug = q.rows[0];
  await pool.query(
    `INSERT INTO public.notifications (user_id, title, message, type)
     VALUES ($1, $2, $3, 'SUGGESTION')`,
    [sug.user_id, `Market Suggestion ${sug.status}`, `Your suggestion "${sug.title}" is now ${sug.status}.`]
  );

  broadcastGlobalSync('SUGGESTION_UPDATED');
  res.json({ suggestion: sug });
});

adminRouter.patch('/disputes/:id', requireAdmin('MANAGE_USERS'), async (req, res) => {
  const schema = z.object({
    status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']),
    resolutionNotes: z.string().max(1500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid dispute update payload' });
    return;
  }
  const q = await pool.query(
    `UPDATE public.disputes
     SET status = $1, resolution_notes = $2, reviewed_by = $3, updated_at = now()
     WHERE id = $4 RETURNING *`,
    [parsed.data.status, parsed.data.resolutionNotes ?? null, req.user!.id, req.params.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Dispute not found' });
    return;
  }
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: `DISPUTE_${parsed.data.status}`,
    entityType: 'DISPUTE',
    entityId: String(req.params.id),
    afterState: parsed.data,
    ip: req.ip,
  });
  broadcastGlobalSync('USER_ACTIVITY');
  res.json({ dispute: q.rows[0] });
});

adminRouter.get('/support', requireAdmin('MANAGE_USERS'), async (_req, res) => {
  const q = await pool.query(
    `SELECT st.*, p.full_name AS user_name, p.email AS user_email
     FROM public.support_tickets st
     JOIN public.profiles p ON p.id = st.user_id
     ORDER BY st.created_at DESC LIMIT 100`
  );
  res.json({ tickets: q.rows });
});

adminRouter.patch('/support/:id', requireAdmin('MANAGE_USERS'), async (req, res) => {
  const schema = z.object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
    adminReply: z.string().max(1500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid support ticket update' });
    return;
  }
  const q = await pool.query(
    `UPDATE public.support_tickets
     SET status = $1, assigned_to = $2, updated_at = now()
     WHERE id = $3 RETURNING *`,
    [parsed.data.status, req.user!.id, req.params.id]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Support ticket not found' });
    return;
  }
  const ticket = q.rows[0];
  await pool.query(
    `INSERT INTO public.notifications (user_id, title, message, type)
     VALUES ($1, $2, $3, 'SYSTEM')`,
    [
      ticket.user_id,
      `Support Ticket ${ticket.status}`,
      parsed.data.adminReply || `Your support ticket "${ticket.subject}" is now ${ticket.status}.`,
    ]
  ).catch(() => {});
  broadcastGlobalSync('NOTIFICATION_PUSHED');
  broadcastGlobalSync('USER_ACTIVITY');
  pool.query<{ email: string; full_name: string }>(`SELECT email, full_name FROM public.profiles WHERE id = $1 LIMIT 1`, [ticket.user_id])
    .then((u) => {
      if (u.rows[0]?.email) {
        void sendSupportUpdateEmail({
          userId: ticket.user_id,
          to: u.rows[0].email,
          fullName: u.rows[0].full_name || 'Member',
          subjectTitle: ticket.subject,
          status: ticket.status,
          reply: parsed.data.adminReply ?? null,
        });
      }
    })
    .catch(() => {});
  res.json({ ticket });
});

adminRouter.get('/payment-settings', requireAdmin('MANAGE_FINANCE'), async (_req, res) => {
  const q = await pool.query<{ value: Record<string, string> }>(
    `SELECT value FROM public.system_settings WHERE key = 'payment_config' LIMIT 1`
  );
  res.json(q.rows[0]?.value ?? { bankName: '', accountName: '', accountNumber: '', accountType: 'Business' });
});

adminRouter.put('/payment-settings', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const schema = z.object({
    bankName: z.string().trim().min(2).max(120),
    accountName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().regex(/^\d{10}$/),
    accountType: z.string().trim().max(40).default('Business'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment settings' });
    return;
  }
  await pool.query(
    `INSERT INTO public.system_settings (key, value, updated_by, updated_at)
     VALUES ('payment_config', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [JSON.stringify(parsed.data), req.user!.id]
  );
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'UPDATE_PAYMENT_SETTINGS',
    entityType: 'SYSTEM_SETTINGS',
    afterState: parsed.data,
    ip: req.ip,
  });
  res.json({ ok: true, ...parsed.data });
});

// ----------------------------------------------------------------------------
// SUPER ADMIN CREATOR TREASURY WALLET (STRICTLY SUPER_ADMIN ONLY)
// ----------------------------------------------------------------------------
adminRouter.get('/creator-wallet', async (req, res) => {
  if (!req.user?.isSuperAdmin) {
    res.status(403).json({ error: 'Super Admin access is required to view the Creator Wallet.' });
    return;
  }
  await pool.query(`INSERT INTO public.creator_wallet (id) VALUES ('CREATOR_TREASURY') ON CONFLICT (id) DO NOTHING`);
  const [wRes, lRes, depSummaryRes, wdSummaryRes, recentDepsRes, recentWdsRes] = await Promise.all([
    pool.query<{
      available_kobo: string;
      total_fees_kobo: string;
      total_sell_deductions_kobo: string;
      total_trade_losses_kobo: string;
      total_withdrawal_fees_kobo: string;
      total_withdrawn_kobo: string;
      updated_at: string;
    }>(`SELECT * FROM public.creator_wallet WHERE id = 'CREATOR_TREASURY' LIMIT 1`),
    pool.query(
      `SELECT l.id, l.source_type, l.direction, l.amount_kobo, l.balance_after_kobo,
              l.reference, l.market_id, m.title AS market_title,
              l.user_id, p.full_name AS user_name, l.metadata, l.created_at
       FROM public.creator_wallet_ledger l
       LEFT JOIN public.markets m ON m.id = l.market_id
       LEFT JOIN public.profiles p ON p.id = l.user_id
       ORDER BY l.created_at DESC
       LIMIT 100`
    ),
    pool.query<{ completed_kobo: string; completed_count: string; pending_count: string; failed_count: string }>(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN amount_kobo ELSE 0 END), 0)::bigint AS completed_kobo,
         COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_count,
         COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_count,
         COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_count
       FROM public.deposits`
    ),
    pool.query<{ successful_kobo: string; successful_fees_kobo: string; successful_count: string; pending_count: string; failed_count: string }>(
      `SELECT
         COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'COMPLETED') THEN amount_kobo ELSE 0 END), 0)::bigint AS successful_kobo,
         COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'COMPLETED') THEN fee_kobo ELSE 0 END), 0)::bigint AS successful_fees_kobo,
         COUNT(*) FILTER (WHERE status IN ('APPROVED', 'COMPLETED'))::int AS successful_count,
         COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_count,
         COUNT(*) FILTER (WHERE status IN ('REJECTED', 'FAILED'))::int AS failed_count
       FROM public.withdrawals`
    ),
    pool.query(
      `SELECT d.id, d.user_id, p.full_name AS user_name, p.email AS user_email,
              d.provider, d.reference, d.amount_kobo, d.status, d.created_at
       FROM public.deposits d
       JOIN public.profiles p ON p.id = d.user_id
       ORDER BY d.created_at DESC
       LIMIT 50`
    ),
    pool.query(
      `SELECT w.id, w.user_id, p.full_name AS user_name, p.email AS user_email,
              w.bank_name, w.account_number, w.reference, w.amount_kobo, w.fee_kobo, w.net_kobo, w.status, w.created_at
       FROM public.withdrawals w
       JOIN public.profiles p ON p.id = w.user_id
       ORDER BY w.created_at DESC
       LIMIT 50`
    ),
  ]);
  const w = wRes.rows[0] || {
    available_kobo: '0',
    total_fees_kobo: '0',
    total_sell_deductions_kobo: '0',
    total_trade_losses_kobo: '0',
    total_withdrawal_fees_kobo: '0',
    total_withdrawn_kobo: '0',
    updated_at: new Date().toISOString(),
  };
  const totalIncomeKobo =
    Number(w.total_fees_kobo || 0) +
    Number(w.total_sell_deductions_kobo || 0) +
    Number(w.total_trade_losses_kobo || 0) +
    Number(w.total_withdrawal_fees_kobo || 0);

  const ds = depSummaryRes.rows[0] || { completed_kobo: '0', completed_count: '0', pending_count: '0', failed_count: '0' };
  const ws = wdSummaryRes.rows[0] || { successful_kobo: '0', successful_fees_kobo: '0', successful_count: '0', pending_count: '0', failed_count: '0' };

  res.json({
    wallet: {
      availableKobo: Number(w.available_kobo || 0),
      totalFeesKobo: Number(w.total_fees_kobo || 0),
      totalSellDeductionsKobo: Number(w.total_sell_deductions_kobo || 0),
      totalTradeLossesKobo: Number(w.total_trade_losses_kobo || 0),
      totalWithdrawalFeesKobo: Number(w.total_withdrawal_fees_kobo || 0),
      totalWithdrawnKobo: Number(w.total_withdrawn_kobo || 0),
      totalIncomeKobo,
      updatedAt: w.updated_at,
    },
    platformSummary: {
      completedDepositsKobo: Number(ds.completed_kobo || 0),
      completedDepositsCount: Number(ds.completed_count || 0),
      pendingDepositsCount: Number(ds.pending_count || 0),
      failedDepositsCount: Number(ds.failed_count || 0),
      successfulWithdrawalsKobo: Number(ws.successful_kobo || 0),
      successfulWithdrawalFeesKobo: Number(ws.successful_fees_kobo || 0),
      successfulWithdrawalsCount: Number(ws.successful_count || 0),
      pendingWithdrawalsCount: Number(ws.pending_count || 0),
      failedWithdrawalsCount: Number(ws.failed_count || 0),
    },
    recentDeposits: recentDepsRes.rows,
    recentWithdrawals: recentWdsRes.rows,
    ledger: lRes.rows,
  });
});

adminRouter.post('/creator-wallet/withdraw', async (req, res) => {
  if (!req.user?.isSuperAdmin) {
    res.status(403).json({ error: 'Super Admin access is required to withdraw from the Creator Wallet.' });
    return;
  }
  const schema = z.object({
    amountNgn: z.number().min(500).max(50_000_000),
    bankName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().regex(/^\d{10}$/),
    accountName: z.string().trim().min(2).max(120).optional(),
    walletPin: z.string().regex(/^\d{4}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid creator withdrawal request' });
    return;
  }

  await verifyUserWalletPin(req.user.id, parsed.data.walletPin);

  const amountKobo = Math.round(parsed.data.amountNgn * 100);
  const reference = `cw_wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const reserved = await withTransaction(async (client) => {
    const wRow = await client.query<{ id: string }>(
      `SELECT id FROM public.wallets WHERE user_id = $1 LIMIT 1`,
      [req.user!.id]
    );
    if (!wRow.rowCount) {
      await client.query(`INSERT INTO public.wallets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [req.user!.id]);
    }
    const walletRes = await client.query<{ id: string }>(`SELECT id FROM public.wallets WHERE user_id = $1 LIMIT 1`, [req.user!.id]);

    const { balanceAfterKobo } = await postCreatorWalletEntry({
      client,
      sourceType: 'WITHDRAWAL_RESERVE',
      direction: 'DEBIT',
      amountKobo,
      reference,
      userId: req.user!.id,
      idempotencyKey: `cw_wd_res:${reference}`,
      metadata: {
        bankName: parsed.data.bankName,
        accountNumber: parsed.data.accountNumber,
        accountName: parsed.data.accountName || 'Super Admin',
      },
    });

    const wdIns = await client.query<{ id: string }>(
      `INSERT INTO public.withdrawals
        (user_id, wallet_id, provider, reference, amount_kobo, fee_kobo, net_kobo, bank_name, account_number, account_name, status, reviewed_by, reviewed_at)
       VALUES ($1, $2, 'BANK_TRANSFER', $3, $4, 0, $4, $5, $6, $7, 'PENDING', $1, now())
       RETURNING id`,
      [
        req.user!.id,
        walletRes.rows[0].id,
        reference,
        amountKobo,
        parsed.data.bankName,
        parsed.data.accountNumber,
        parsed.data.accountName || 'CampusX Creator',
      ]
    );

    return { withdrawalId: wdIns.rows[0].id, balanceAfterKobo };
  });

  await logAudit({
    actorId: req.user.id,
    actorRoles: req.user.roles,
    action: 'CREATOR_WALLET_WITHDRAWAL',
    entityType: 'CREATOR_WALLET',
    entityId: reserved.withdrawalId,
    afterState: { reference, amountKobo, mode: 'MANUAL_BANK_TRANSFER' },
    ip: req.ip,
  });
  broadcastGlobalSync('WALLET_UPDATED');
  res.status(201).json({
    ok: true,
    reference,
    withdrawalId: reserved.withdrawalId,
    amountKobo,
    balanceAfterKobo: reserved.balanceAfterKobo,
    status: 'PENDING',
  });
});

// ----------------------------------------------------------------------------
// CAMPUS AMBASSADOR CODES & REVENUE ANALYTICS
// ----------------------------------------------------------------------------
adminRouter.get('/ambassadors', requireAdmin('MANAGE_USERS'), async (_req, res) => {
  const q = await pool.query(
    `SELECT a.code, a.label, a.commission_bps, a.is_active, a.created_at,
            p.email AS owner_email, p.full_name AS owner_name,
            (SELECT COUNT(*)::int FROM public.profiles pr WHERE lower(COALESCE(pr.ambassador_code, '')) = lower(a.code)) AS signups_count
     FROM public.ambassador_codes a
     LEFT JOIN public.profiles p ON p.id = a.owner_user_id
     ORDER BY a.created_at DESC`
  ).catch(() => ({ rows: [] }));
  res.json({ ambassadors: q.rows });
});

adminRouter.post('/ambassadors', requireAdmin('MANAGE_USERS'), async (req, res) => {
  const schema = z.object({
    code: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_-]+$/),
    ownerEmail: z.string().email(),
    label: z.string().trim().max(80).default('Campus Ambassador'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid alphanumeric code (3-24 chars) and owner email' });
    return;
  }
  const uRes = await pool.query<{ id: string }>(`SELECT id FROM public.profiles WHERE lower(email) = $1 LIMIT 1`, [
    parsed.data.ownerEmail.toLowerCase(),
  ]);
  if (!uRes.rowCount) {
    res.status(404).json({ error: 'User account not found for that email' });
    return;
  }
  const codeUpper = parsed.data.code.toUpperCase();
  const ins = await pool.query(
    `INSERT INTO public.ambassador_codes (code, owner_user_id, label)
     VALUES ($1, $2, $3)
     ON CONFLICT (code) DO UPDATE SET owner_user_id = excluded.owner_user_id, label = excluded.label, is_active = true
     RETURNING *`,
    [codeUpper, uRes.rows[0].id, parsed.data.label]
  );
  res.status(201).json({ ok: true, ambassador: ins.rows[0] });
});

adminRouter.get('/revenue-analytics', requireAdmin('MANAGE_FINANCE'), async (_req, res) => {
  const [totalsRes, dailyRes] = await Promise.all([
    pool.query<{ trading_fees_kobo: string; withdrawal_fees_kobo: string; trades_count: number; payouts_count: number }>(
      `SELECT
         COALESCE((SELECT SUM(fee_kobo) FROM public.trades), 0)::bigint AS trading_fees_kobo,
         COALESCE((SELECT SUM(fee_kobo) FROM public.withdrawals WHERE status = 'APPROVED'), 0)::bigint AS withdrawal_fees_kobo,
         COALESCE((SELECT COUNT(*) FROM public.trades), 0)::int AS trades_count,
         COALESCE((SELECT COUNT(*) FROM public.withdrawals WHERE status = 'APPROVED'), 0)::int AS payouts_count`
    ),
    pool.query<{ day: string; trading_fees_kobo: string; withdrawal_fees_kobo: string }>(
      `WITH days AS (
         SELECT generate_series(CURRENT_DATE - 13, CURRENT_DATE, interval '1 day')::date AS d
       )
       SELECT to_char(days.d, 'YYYY-MM-DD') AS day,
              COALESCE((SELECT SUM(fee_kobo) FROM public.trades t WHERE t.created_at::date = days.d), 0)::bigint AS trading_fees_kobo,
              COALESCE((SELECT SUM(fee_kobo) FROM public.withdrawals w WHERE w.status = 'APPROVED' AND w.created_at::date = days.d), 0)::bigint AS withdrawal_fees_kobo
       FROM days
       ORDER BY days.d ASC`
    ),
  ]);
  const t = totalsRes.rows[0];
  const tradingFeesKobo = Number(t?.trading_fees_kobo || 0);
  const withdrawalFeesKobo = Number(t?.withdrawal_fees_kobo || 0);
  res.json({
    totalTradingFeesKobo: tradingFeesKobo,
    totalWithdrawalFeesKobo: withdrawalFeesKobo,
    totalRevenueKobo: tradingFeesKobo + withdrawalFeesKobo,
    tradesCount: Number(t?.trades_count || 0),
    payoutsCount: Number(t?.payouts_count || 0),
    dailySeries: dailyRes.rows.map((r) => ({
      day: r.day,
      tradingFeesKobo: Number(r.trading_fees_kobo || 0),
      withdrawalFeesKobo: Number(r.withdrawal_fees_kobo || 0),
      totalKobo: Number(r.trading_fees_kobo || 0) + Number(r.withdrawal_fees_kobo || 0),
    })),
  });
});

adminRouter.get('/reconciliation', requireAdmin('MANAGE_FINANCE'), async (_req, res) => {
  const [wRes, dRes, wdRes] = await Promise.all([
    pool.query<{
      available_kobo: string;
      reserved_kobo: string;
      referral_points_kobo: string;
    }>(
      `SELECT
         COALESCE(SUM(available_kobo), 0)::bigint AS available_kobo,
         COALESCE(SUM(reserved_kobo), 0)::bigint AS reserved_kobo,
         COALESCE(SUM(COALESCE(referral_points_kobo, 0)), 0)::bigint AS referral_points_kobo
       FROM public.wallets`
    ),
    pool.query<{ completed_kobo: string; completed_count: number }>(
      `SELECT
         COALESCE(SUM(amount_kobo) FILTER (WHERE status = 'COMPLETED'), 0)::bigint AS completed_kobo,
         COALESCE(COUNT(*) FILTER (WHERE status = 'COMPLETED'), 0)::int AS completed_count
       FROM public.deposits`
    ),
    pool.query<{
      pending_kobo: string;
      pending_count: number;
      approved_kobo: string;
      approved_count: number;
      completed_kobo: string;
      completed_count: number;
      fees_kobo: string;
    }>(
      `SELECT
         COALESCE(SUM(net_kobo) FILTER (WHERE status = 'PENDING'), 0)::bigint AS pending_kobo,
         COALESCE(COUNT(*) FILTER (WHERE status = 'PENDING'), 0)::int AS pending_count,
         COALESCE(SUM(net_kobo) FILTER (WHERE status = 'APPROVED'), 0)::bigint AS approved_kobo,
         COALESCE(COUNT(*) FILTER (WHERE status = 'APPROVED'), 0)::int AS approved_count,
         COALESCE(SUM(net_kobo) FILTER (WHERE status = 'COMPLETED'), 0)::bigint AS completed_kobo,
         COALESCE(COUNT(*) FILTER (WHERE status = 'COMPLETED'), 0)::int AS completed_count,
         COALESCE(SUM(fee_kobo) FILTER (WHERE status IN ('APPROVED', 'COMPLETED')), 0)::bigint AS fees_kobo
       FROM public.withdrawals`
    ),
  ]);
  const w = wRes.rows[0];
  const d = dRes.rows[0];
  const wd = wdRes.rows[0];
  const availableKobo = Number(w?.available_kobo || 0);
  const reservedKobo = Number(w?.reserved_kobo || 0);
  res.json({
    userWalletLiabilityKobo: availableKobo + reservedKobo,
    availableKobo,
    reservedKobo,
    referralPointsKobo: Number(w?.referral_points_kobo || 0),
    completedDepositsKobo: Number(d?.completed_kobo || 0),
    completedDepositsCount: Number(d?.completed_count || 0),
    pendingWithdrawalsKobo: Number(wd?.pending_kobo || 0),
    pendingWithdrawalsCount: Number(wd?.pending_count || 0),
    approvedWithdrawalsKobo: Number(wd?.approved_kobo || 0),
    approvedWithdrawalsCount: Number(wd?.approved_count || 0),
    completedWithdrawalsKobo: Number(wd?.completed_kobo || 0),
    completedWithdrawalsCount: Number(wd?.completed_count || 0),
    withdrawalFeesEarnedKobo: Number(wd?.fees_kobo || 0),
  });
});

adminRouter.post('/markets/bulk-status', requireAdmin('MANAGE_MARKETS'), async (req, res) => {
  const schema = z.object({
    marketIds: z.array(z.string().uuid()).min(1).max(100),
    status: z.enum(['OPEN', 'PAUSED']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select valid markets and target status' });
    return;
  }
  const { marketIds, status } = parsed.data;
  const q = await pool.query<{ id: string }>(
    `UPDATE public.markets
     SET status = $1, updated_at = now()
     WHERE id = ANY($2::uuid[]) AND status IN ('OPEN', 'PAUSED')
     RETURNING id`,
    [status, marketIds]
  );
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles || ['ADMIN'],
    action: `BULK_MARKETS_${status}`,
    entityType: 'market',
    entityId: `${q.rowCount} markets`,
    afterState: { marketIds, status },
  });
  broadcastGlobalSync('MARKET_STATUS');
  res.json({ ok: true, updatedCount: q.rowCount ?? 0, status });
});

adminRouter.get('/push-vapid-key', async (_req, res) => {
  const publicKey = await getVapidPublicKey();
  res.json({ publicKey });
});

adminRouter.post('/push-subscribe', async (req, res) => {
  const schema = z.object({
    endpoint: z.string().url().max(2000),
    keys: z.object({
      p256dh: z.string().min(10).max(500),
      auth: z.string().min(5).max(300),
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid push subscription payload' });
    return;
  }
  const { endpoint, keys } = parsed.data;
  await pool.query(
    `INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint)
     DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, updated_at = now()`,
    [req.user!.id, endpoint, keys.p256dh, keys.auth, String(req.headers['user-agent'] || '').slice(0, 300)]
  );
  res.status(201).json({ ok: true });
});

adminRouter.delete('/push-subscribe', async (req, res) => {
  const endpoint = String((req.body as any)?.endpoint || '').trim();
  if (endpoint) {
    await pool.query(`DELETE FROM public.push_subscriptions WHERE endpoint = $1 AND user_id = $2`, [endpoint, req.user!.id]);
  }
  res.json({ ok: true });
});

adminRouter.post('/push-test', async (req, res) => {
  const sentCount = await sendTestPushToUser(req.user!.id);
  if (!sentCount) {
    res.status(400).json({ error: 'No active device subscription found. Tap Enable Device Alerts first.' });
    return;
  }
  res.json({ ok: true, sentCount });
});


adminRouter.get('/withdrawal-freeze', requireAdmin('MANAGE_FINANCE'), async (_req, res) => {
  const q = await pool.query<{ value: { frozen?: boolean; message?: string } }>(
    `SELECT value FROM public.system_settings WHERE key = 'withdrawal_freeze' LIMIT 1`
  );
  res.json(q.rows[0]?.value || { frozen: false, message: '' });
});

adminRouter.post('/withdrawal-freeze', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const frozen = Boolean((req.body as any)?.frozen);
  const message = String((req.body as any)?.message || '').trim().slice(0, 300);
  const val = { frozen, message, updatedBy: req.user!.id, updatedAt: new Date().toISOString() };
  await pool.query(
    `INSERT INTO public.system_settings (key, value, updated_by, updated_at)
     VALUES ('withdrawal_freeze', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [JSON.stringify(val), req.user!.id]
  );
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: frozen ? 'WITHDRAWALS_FROZEN' : 'WITHDRAWALS_UNFROZEN',
    entityType: 'SYSTEM',
    afterState: val,
    ip: req.ip,
  });
  broadcastGlobalSync('WALLET_UPDATED');
  res.json(val);
});


adminRouter.post('/withdrawals/:id/retry-squad', requireAdmin('MANAGE_FINANCE'), async (req, res) => {
  const wdId = String(req.params.id || '').trim();
  const q = await pool.query<{
    id: string;
    user_id: string;
    bank_name: string;
    account_number: string;
    account_name: string;
    net_kobo: string;
    fee_kobo: string;
    reference: string;
    status: string;
  }>(
    `SELECT id, user_id, bank_name, account_number, account_name, net_kobo, fee_kobo, reference, status
     FROM public.withdrawals WHERE id = $1 LIMIT 1`,
    [wdId]
  );
  if (!q.rowCount) {
    res.status(404).json({ error: 'Withdrawal not found' });
    return;
  }
  const w = q.rows[0];
  if (!['PENDING', 'APPROVED'].includes(w.status)) {
    res.status(409).json({ error: `Withdrawal is already ${w.status}` });
    return;
  }
  const retryRef = `${w.reference}_r${Date.now().toString(36).slice(-4)}`;
  const payout = await initiateSquadBankPayout({
    bankName: w.bank_name,
    accountNumber: w.account_number,
    accountName: w.account_name || 'CampusX Member',
    netKobo: Number(w.net_kobo),
    reference: retryRef,
    reason: 'CampusX wallet withdrawal retry',
  });
  if (!payout.ok) {
    await pool.query(
      `UPDATE public.withdrawals SET admin_notes = $1, updated_at = now() WHERE id = $2`,
      [`Squad fallback: ${payout.message || payout.status}`, w.id]
    ).catch(() => {});
    res.status(400).json({ error: payout.message || 'SquadCo transfer failed again. Use manual bank transfer.' });
    return;
  }
  const txCode = payout.transferCode || retryRef;
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE public.withdrawals
       SET status = 'COMPLETED',
           provider = 'SQUAD',
           bank_transfer_reference = $1,
           payment_confirmed_by = $2,
           payment_confirmed_at = now(),
           admin_notes = 'Auto-paid via SquadCo (Retry)',
           updated_at = now()
       WHERE id = $3`,
      [txCode, req.user!.id, w.id]
    );
    const feeKobo = Number(w.fee_kobo || 0);
    if (feeKobo > 0) {
      await postCreatorWalletEntry({
        client,
        sourceType: 'WITHDRAWAL_FEE',
        direction: 'CREDIT',
        amountKobo: feeKobo,
        reference: w.reference,
        userId: w.user_id,
        idempotencyKey: `cw_wdfee:${w.id}`,
        metadata: { withdrawalId: w.id, bankTransferReference: txCode },
      });
    }
  });
  await logAudit({
    actorId: req.user!.id,
    actorRoles: req.user!.roles,
    action: 'WITHDRAWAL_SQUAD_RETRY_COMPLETED',
    entityType: 'WITHDRAWAL',
    entityId: w.id,
    afterState: { transferCode: txCode },
    ip: req.ip,
  });
  broadcastGlobalSync('WITHDRAWAL_UPDATED');
  void sendUserPushNotification([w.user_id], {
    title: 'Withdrawal Completed',
    body: `₦${Math.round(Number(w.net_kobo) / 100).toLocaleString('en-NG')} has been sent to ${w.bank_name} via SquadCo (${txCode}).`,
    tag: `wd-user-${w.reference}`,
    url: '/?page=transactions',
  });
  res.json({ ok: true, status: 'COMPLETED', transferCode: txCode });
});
