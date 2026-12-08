import type { NextFunction, Request, Response } from 'express';
import { pool, supabaseAdmin } from '../db/pool.js';
import { env } from '../config/env.js';
import { sendWelcomeEmail } from '../services/email.js';

export type AdminPermission =
  | 'MANAGE_ADMINS'
  | 'MANAGE_USERS'
  | 'MANAGE_MARKETS'
  | 'RESOLVE_MARKETS'
  | 'APPROVE_SETTLEMENT'
  | 'MANAGE_FINANCE'
  | 'MANAGE_RISK'
  | 'MANAGE_SPORTS'
  | 'MANAGE_ANNOUNCEMENTS'
  | 'VIEW_SYSTEM_HEALTH'
  | 'VIEW_AUDIT_LOGS';

export interface AuthUserContext {
  id: string;
  email: string;
  fullName: string;
  status: string;
  selfExcludedUntil: string | null;
  dailyTradeLimitKobo: number;
  roles: string[];
  permissions: Set<AdminPermission>;
  isSuperAdmin: boolean;
  isAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserContext;
    }
  }
}

const ALL_PERMISSIONS: AdminPermission[] = [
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
];

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Supabase authentication is not configured on the server' });
      return;
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user || !data.user.email) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }

    const sbUser = data.user;
    const email = sbUser.email!.toLowerCase();
    const fullName =
      (sbUser.user_metadata?.full_name as string) ||
      (sbUser.user_metadata?.name as string) ||
      email.split('@')[0];
    const metaUsername =
      typeof sbUser.user_metadata?.username === 'string' && /^[a-zA-Z0-9_]{3,32}$/.test(sbUser.user_metadata.username)
        ? sbUser.user_metadata.username
        : null;

    // Ensure profile and wallet exist in PostgreSQL
    await pool.query(
      `INSERT INTO public.profiles (id, email, full_name, username, last_login_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (id) DO UPDATE SET
         email = excluded.email,
         username = COALESCE(public.profiles.username, excluded.username),
         last_login_at = now()`,
      [sbUser.id, email, fullName, metaUsername]
    );
    await pool.query(
      `INSERT INTO public.wallets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [sbUser.id]
    );

    const welcomeClaim = await pool.query<{ email: string; full_name: string }>(
      `UPDATE public.profiles
       SET welcome_email_sent_at = now()
       WHERE id = $1 AND welcome_email_sent_at IS NULL
       RETURNING email, full_name`,
      [sbUser.id]
    ).catch(() => ({ rowCount: 0, rows: [] as Array<{ email: string; full_name: string }> }));

    if (welcomeClaim.rowCount && welcomeClaim.rows[0]?.email) {
      void sendWelcomeEmail({
        userId: sbUser.id,
        to: welcomeClaim.rows[0].email,
        fullName: welcomeClaim.rows[0].full_name || fullName,
      });
    }

    // Bootstrap SUPER_ADMIN if email is in SUPER_ADMIN_EMAILS env and verified
    if (env.superAdminEmails.includes(email) && sbUser.email_confirmed_at) {
      const roleInsert = await pool.query<{ id: string }>(
        `INSERT INTO public.admin_roles (user_id, role_code, role_title, status)
         VALUES ($1, 'SUPER_ADMIN', 'Super Administrator', 'ACTIVE')
         ON CONFLICT (user_id, role_code) DO UPDATE SET status = 'ACTIVE'
         RETURNING id`,
        [sbUser.id]
      );
      const roleId = roleInsert.rows[0].id;
      for (const perm of ALL_PERMISSIONS) {
        await pool.query(
          `INSERT INTO public.admin_permissions (admin_role_id, permission)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [roleId, perm]
        );
      }
    }

    // Sync server-side admin_allowlist for verified accounts
    if (sbUser.email_confirmed_at) {
      const allowRes = await pool.query<{ id: string; assigned_role: string; title: string }>(
        `SELECT id, assigned_role, title
         FROM public.admin_allowlist
         WHERE is_active = true AND (verified_user_id = $1 OR lower(verified_email) = $2)`,
        [sbUser.id, email]
      );
      for (const slot of allowRes.rows) {
        await pool.query(
          `UPDATE public.admin_allowlist SET verified_user_id = $1, updated_at = now() WHERE id = $2 AND verified_user_id IS NULL`,
          [sbUser.id, slot.id]
        );
        const rIns = await pool.query<{ id: string }>(
          `INSERT INTO public.admin_roles (user_id, role_code, role_title, status)
           VALUES ($1, $2, $3, 'ACTIVE')
           ON CONFLICT (user_id, role_code) DO UPDATE SET status = 'ACTIVE'
           RETURNING id`,
          [sbUser.id, slot.assigned_role, slot.title]
        );
        if (slot.assigned_role === 'SUPER_ADMIN') {
          for (const perm of ALL_PERMISSIONS) {
            await pool.query(
              `INSERT INTO public.admin_permissions (admin_role_id, permission) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [rIns.rows[0].id, perm]
            );
          }
        }
      }
    }

    const profileRes = await pool.query<{
      status: string;
      full_name: string;
      self_excluded_until: string | null;
      daily_trade_limit_kobo: number;
    }>(
      `SELECT status, full_name, self_excluded_until, daily_trade_limit_kobo FROM public.profiles WHERE id = $1`,
      [sbUser.id]
    );
    const profile = profileRes.rows[0];
    if (!profile || profile.status === 'SUSPENDED' || profile.status === 'CLOSED') {
      res.status(403).json({ error: 'This account is suspended or closed' });
      return;
    }

    const rolesRes = await pool.query<{ role_code: string; permission: AdminPermission | null }>(
      `SELECT ar.role_code, ap.permission
       FROM public.admin_roles ar
       LEFT JOIN public.admin_permissions ap ON ap.admin_role_id = ar.id
       WHERE ar.user_id = $1 AND ar.status = 'ACTIVE'`,
      [sbUser.id]
    );

    const roles = Array.from(new Set(rolesRes.rows.map((r) => r.role_code)));
    const permissions = new Set<AdminPermission>();
    for (const row of rolesRes.rows) {
      if (row.permission) permissions.add(row.permission);
    }

    const isSuperAdmin = roles.includes('SUPER_ADMIN');
    if (isSuperAdmin) {
      ALL_PERMISSIONS.forEach((p) => permissions.add(p));
    }

    req.user = {
      id: sbUser.id,
      email,
      fullName: profile.full_name,
      status: profile.status,
      selfExcludedUntil: profile.self_excluded_until,
      dailyTradeLimitKobo: Number(profile.daily_trade_limit_kobo ?? 5_000_000),
      roles,
      permissions,
      isSuperAdmin,
      isAdmin: roles.length > 0,
    };

    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(500).json({ error: 'Authentication verification failed' });
  }
}

export function requireAdmin(requiredPermission?: AdminPermission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !req.user.isAdmin) {
      res.status(403).json({ error: 'Administrator access required' });
      return;
    }
    if (requiredPermission && !req.user.isSuperAdmin && !req.user.permissions.has(requiredPermission)) {
      res.status(403).json({ error: `Missing required permission: ${requiredPermission}` });
      return;
    }
    next();
  };
}
