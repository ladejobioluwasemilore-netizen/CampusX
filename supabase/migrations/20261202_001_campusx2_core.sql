-- ============================================================================
-- CAMPUS X 2.0 — CORE RELATIONAL SCHEMA, RLS & SEED DATA (PostgreSQL / Supabase)
-- Currency unit: NGN stored in integer kobo (1 NGN = 100 kobo) for exactness.
-- Share quantities: NUMERIC(18, 6); Probabilities/Prices: NUMERIC(12, 8).
-- ============================================================================

create extension if not exists pgcrypto;

-- Cleanly replace legacy CampusX 1.0 market/wallet/ledger tables while preserving auth.users & profiles
drop table if exists
  public.settlements,
  public.market_resolutions,
  public.trade_fees,
  public.trades,
  public.market_positions,
  public.market_price_history,
  public.market_prices,
  public.market_outcomes,
  public.markets,
  public.market_suggestions,
  public.payment_events,
  public.wallet_ledger,
  public.deposits,
  public.withdrawals,
  public.wallets,
  public.positions,
  public.ledger_entries,
  public.ledger_transactions,
  public.wallet_requests,
  public.admin_audit_logs,
  public.shared_markets,
  public.user_activity,
  public.user_states,
  public.users,
  public.user_roles,
  public.admin_access_assignments,
  public.admin_id_allowlist
cascade;

-- ----------------------------------------------------------------------------
-- 1. INSTITUTIONAL HIERARCHY (Multi-university ready; seeded with FUNAAB)
-- ----------------------------------------------------------------------------
create table if not exists public.universities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  short_name text not null,
  country text not null default 'NG',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.colleges (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete cascade,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (university_id, code)
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (college_id, code)
);

-- ----------------------------------------------------------------------------
-- 2. PROFILES & RBAC (Super Admin + Granular Admin Permissions)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  username text unique,
  full_name text not null,
  phone text,
  avatar_url text,
  university_id uuid references public.universities(id) on delete set null,
  college_id uuid references public.colleges(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  campus text default 'FUNAAB',
  department text,
  level text,
  student_id_verified boolean not null default false,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED', 'RESTRICTED', 'CLOSED')),
  suspension_reason text,
  suspended_at timestamptz,
  self_excluded_until timestamptz,
  daily_trade_limit_kobo bigint not null default 5000000, -- ₦50,000 default daily limit
  notification_preferences jsonb not null default '{"trades":true,"deposits":true,"settlements":true,"announcements":true,"priceAlerts":false}'::jsonb,
  display_preferences jsonb not null default '{"theme":"dark","reducedMotion":false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

alter table public.profiles add column if not exists username text unique;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists university_id uuid references public.universities(id) on delete set null;
alter table public.profiles add column if not exists college_id uuid references public.colleges(id) on delete set null;
alter table public.profiles add column if not exists department_id uuid references public.departments(id) on delete set null;
alter table public.profiles add column if not exists student_id_verified boolean not null default false;
alter table public.profiles add column if not exists suspension_reason text;
alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists self_excluded_until timestamptz;
alter table public.profiles add column if not exists daily_trade_limit_kobo bigint not null default 5000000;
alter table public.profiles add column if not exists notification_preferences jsonb not null default '{"trades":true,"deposits":true,"settlements":true,"announcements":true,"priceAlerts":false}'::jsonb;
alter table public.profiles add column if not exists display_preferences jsonb not null default '{"theme":"dark","reducedMotion":false}'::jsonb;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_profiles_email on public.profiles(lower(email));
create index if not exists idx_profiles_status on public.profiles(status);

-- Granular role assignments (Super Admin assigns/revokes these)
create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_code text not null check (role_code in (
    'SUPER_ADMIN',
    'CEO',
    'BACKEND_DEV',
    'FINANCIAL_EXPERT',
    'PRODUCT_MANAGER',
    'PR_MANAGER',
    'SPORTS_ANALYST'
  )),
  role_title text not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'REVOKED')),
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_activity_at timestamptz,
  unique (user_id, role_code)
);

create table if not exists public.admin_permissions (
  id uuid primary key default gen_random_uuid(),
  admin_role_id uuid not null references public.admin_roles(id) on delete cascade,
  permission text not null check (permission in (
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
    'VIEW_AUDIT_LOGS'
  )),
  created_at timestamptz not null default now(),
  unique (admin_role_id, permission)
);

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  ip_address text,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. MARKET CATEGORIES & MARKETS (LMSR + Election + Sports)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  image_url text,
  icon text,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'HIDDEN')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.markets (
  id uuid primary key default gen_random_uuid(),
  university_id uuid references public.universities(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  category_slug text not null default 'campus-life',
  market_type text not null default 'BINARY' check (market_type in ('BINARY', 'MULTI_OUTCOME', 'ELECTION', 'SPORTS')),
  title text not null,
  description text not null default '',
  image_url text,
  status text not null default 'DRAFT' check (status in (
    'DRAFT', 'PENDING_APPROVAL', 'OPEN', 'SUSPENDED', 'CLOSED', 'PENDING_RESOLUTION', 'RESOLVED', 'CANCELLED'
  )),
  -- LMSR parameters
  liquidity_b numeric(18, 6) not null default 100.000000 check (liquidity_b > 0),
  fee_bps integer not null default 200 check (fee_bps >= 0 and fee_bps <= 1000), -- 200 bps = 2.00%
  settlement_value_kobo bigint not null default 100 check (settlement_value_kobo > 0), -- ₦1.00 = 100 kobo per winning share
  max_position_shares numeric(18, 6) not null default 10000.000000,
  max_exposure_kobo bigint not null default 50000000, -- ₦500,000 default cap
  total_volume_kobo bigint not null default 0,
  pool_collected_kobo bigint not null default 0,
  -- Timing & Resolution
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  resolution_deadline timestamptz,
  resolution_criteria text not null,
  resolution_source text not null,
  -- Election & Sports metadata
  metadata jsonb not null default '{}'::jsonb,
  suspension_reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_markets_status_closes on public.markets(status, closes_at);
create index if not exists idx_markets_category on public.markets(category_slug, status);

create table if not exists public.market_outcomes (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_index integer not null,
  code text not null, -- e.g. 'YES', 'NO', 'CAND_1', 'HOME', 'DRAW', 'AWAY'
  label text not null,
  image_url text,
  metadata jsonb not null default '{}'::jsonb,
  net_shares numeric(18, 6) not null default 0.000000, -- q_i in LMSR
  initial_q numeric(18, 6) not null default 0.000000,  -- q_i(0) for C(0) baseline
  is_winner boolean,
  created_at timestamptz not null default now(),
  unique (market_id, outcome_index),
  unique (market_id, code)
);

create table if not exists public.market_prices (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes(id) on delete cascade,
  price numeric(12, 8) not null check (price > 0 and price < 1),
  probability numeric(12, 8) not null check (probability > 0 and probability < 1),
  decimal_odds numeric(12, 4) not null check (decimal_odds > 1),
  updated_at timestamptz not null default now(),
  unique (market_id, outcome_id)
);

create table if not exists public.market_price_history (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes(id) on delete cascade,
  prev_price numeric(12, 8) not null,
  new_price numeric(12, 8) not null,
  prev_probability numeric(12, 8) not null,
  new_probability numeric(12, 8) not null,
  trade_id uuid,
  recorded_at timestamptz not null default now()
);

create index if not exists idx_mph_market_time on public.market_price_history(market_id, recorded_at desc);

-- ----------------------------------------------------------------------------
-- 4. TRADING, POSITIONS & FEES
-- ----------------------------------------------------------------------------
create table if not exists public.market_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes(id) on delete cascade,
  shares numeric(18, 6) not null default 0 check (shares >= 0),
  total_cost_kobo bigint not null default 0 check (total_cost_kobo >= 0),
  avg_entry_price numeric(12, 8) not null default 0,
  realized_pnl_kobo bigint not null default 0,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED', 'SETTLED', 'REFUNDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, market_id, outcome_id)
);

create index if not exists idx_positions_user_status on public.market_positions(user_id, status);

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes(id) on delete cascade,
  side text not null check (side in ('BUY', 'SELL')),
  shares numeric(18, 6) not null check (shares > 0),
  gross_amount_kobo bigint not null check (gross_amount_kobo >= 0),
  fee_kobo bigint not null default 0 check (fee_kobo >= 0),
  net_amount_kobo bigint not null check (net_amount_kobo >= 0),
  price_before numeric(12, 8) not null,
  price_after numeric(12, 8) not null,
  idempotency_key text unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_trades_user on public.trades(user_id, created_at desc);
create index if not exists idx_trades_market on public.trades(market_id, created_at desc);

create table if not exists public.trade_fees (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades(id) on delete cascade,
  market_id uuid not null references public.markets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  fee_kobo bigint not null check (fee_kobo >= 0),
  fee_bps integer not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. DOUBLE-ENTRY WALLET & PAYMENT ENGINE
-- ----------------------------------------------------------------------------
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  currency text not null default 'NGN',
  available_kobo bigint not null default 0 check (available_kobo >= 0),
  reserved_kobo bigint not null default 0 check (reserved_kobo >= 0),
  pending_kobo bigint not null default 0 check (pending_kobo >= 0),
  is_sandbox boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  entry_type text not null check (entry_type in (
    'DEPOSIT', 'WITHDRAWAL', 'WITHDRAWAL_RESERVE', 'WITHDRAWAL_RELEASE',
    'TRADE_DEBIT', 'TRADE_CREDIT', 'FEE_DEBIT', 'SETTLEMENT_CREDIT',
    'REFUND_CREDIT', 'REVERSAL', 'ADMIN_ADJUSTMENT', 'SANDBOX_FAUCET'
  )),
  direction text not null check (direction in ('CREDIT', 'DEBIT')),
  amount_kobo bigint not null check (amount_kobo > 0),
  balance_after_kobo bigint not null check (balance_after_kobo >= 0),
  currency text not null default 'NGN',
  reference text not null,
  market_id uuid references public.markets(id) on delete set null,
  trade_id uuid references public.trades(id) on delete set null,
  idempotency_key text unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_ledger_user_time on public.wallet_ledger(user_id, created_at desc);

create table if not exists public.deposits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  provider text not null check (provider in ('PAYSTACK', 'FLUTTERWAVE', 'BANK_TRANSFER', 'SANDBOX')),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN',
  status text not null default 'PENDING' check (status in ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  is_sandbox boolean not null default true,
  provider_checkout_url text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  provider text not null check (provider in ('PAYSTACK', 'FLUTTERWAVE', 'BANK_TRANSFER', 'SANDBOX')),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  fee_kobo bigint not null default 0 check (fee_kobo >= 0),
  currency text not null default 'NGN',
  bank_code text,
  account_number_masked text,
  account_name text,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED', 'REJECTED', 'FAILED')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_type text not null,
  external_event_id text not null,
  reference text,
  signature_valid boolean not null default false,
  payload jsonb not null,
  processed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (provider, external_event_id)
);

-- ----------------------------------------------------------------------------
-- 6. SETTLEMENT, RESOLUTIONS & DISPUTES (Maker-Checker)
-- ----------------------------------------------------------------------------
create table if not exists public.market_resolutions (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null unique references public.markets(id) on delete cascade,
  proposed_outcome_id uuid references public.market_outcomes(id) on delete set null,
  resolution_action text not null check (resolution_action in ('RESOLVE', 'CANCEL_VOID')),
  official_source_url text,
  evidence_notes text not null,
  proposed_by uuid not null references public.profiles(id) on delete restrict,
  proposed_at timestamptz not null default now(),
  approved_by uuid references public.profiles(id) on delete restrict,
  approved_at timestamptz,
  status text not null default 'PENDING_VERIFICATION' check (status in ('PENDING_VERIFICATION', 'APPROVED', 'SETTLED', 'REJECTED'))
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  position_id uuid not null references public.market_positions(id) on delete cascade,
  payout_kobo bigint not null check (payout_kobo >= 0),
  settlement_type text not null check (settlement_type in ('WIN_PAYOUT', 'VOID_REFUND')),
  idempotency_key text not null unique,
  settled_at timestamptz not null default now(),
  unique (market_id, position_id)
);

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  evidence text,
  status text not null default 'OPEN' check (status in ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolution_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. NOTIFICATIONS, WATCHLISTS, SUGGESTIONS, ANNOUNCEMENTS, SUPPORT
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null check (type in ('SYSTEM', 'SECURITY', 'DEPOSIT', 'WITHDRAWAL', 'TRADE', 'SETTLEMENT', 'ANNOUNCEMENT', 'SUGGESTION')),
  is_read boolean not null default false,
  related_market_id uuid references public.markets(id) on delete set null,
  related_tx_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_unread on public.notifications(user_id, is_read, created_at desc);

create table if not exists public.watchlists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id uuid not null references public.markets(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, market_id)
);

create table if not exists public.market_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  category_slug text not null,
  suggested_outcomes jsonb not null default '["YES","NO"]'::jsonb,
  event_date timestamptz,
  additional_info text,
  contact_email text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'CONVERTED')),
  admin_notes text,
  converted_market_id uuid references public.markets(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  priority text not null default 'NORMAL' check (priority in ('NORMAL', 'IMPORTANT', 'URGENT')),
  is_published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  message text not null,
  category text not null default 'GENERAL',
  status text not null default 'OPEN' check (status in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. RISK ENGINE, AUDIT LOGS, IDEMPOTENCY & SYSTEM SETTINGS
-- ----------------------------------------------------------------------------
create table if not exists public.risk_limits (
  id uuid primary key default gen_random_uuid(),
  scope text not null unique check (scope in ('GLOBAL', 'DEFAULT_MARKET')),
  approved_risk_capital_kobo bigint not null default 500000000, -- ₦5,000,000
  amber_threshold_pct numeric(5, 2) not null default 70.00,
  red_threshold_pct numeric(5, 2) not null default 90.00,
  max_user_trade_kobo bigint not null default 10000000, -- ₦100,000 per single trade
  max_user_daily_kobo bigint not null default 50000000, -- ₦500,000 daily
  max_withdrawal_velocity_per_hour integer not null default 3,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.risk_snapshots (
  id uuid primary key default gen_random_uuid(),
  market_id uuid references public.markets(id) on delete cascade,
  max_liability_kobo bigint not null,
  amm_net_deficit_kobo bigint not null,
  available_capital_kobo bigint not null,
  utilization_pct numeric(7, 2) not null,
  status_band text not null check (status_band in ('GREEN', 'AMBER', 'RED')),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_state jsonb,
  after_state jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_time on public.audit_logs(created_at desc);

create table if not exists public.idempotency_keys (
  key text primary key,
  user_id uuid not null,
  endpoint text not null,
  status_code integer not null,
  response_body jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid() and ar.status = 'ACTIVE'
  );
$$;

alter table public.universities enable row level security;
alter table public.colleges enable row level security;
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.admin_permissions enable row level security;
alter table public.user_sessions enable row level security;
alter table public.categories enable row level security;
alter table public.markets enable row level security;
alter table public.market_outcomes enable row level security;
alter table public.market_prices enable row level security;
alter table public.market_price_history enable row level security;
alter table public.market_positions enable row level security;
alter table public.trades enable row level security;
alter table public.trade_fees enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.deposits enable row level security;
alter table public.withdrawals enable row level security;
alter table public.payment_events enable row level security;
alter table public.market_resolutions enable row level security;
alter table public.settlements enable row level security;
alter table public.disputes enable row level security;
alter table public.notifications enable row level security;
alter table public.watchlists enable row level security;
alter table public.market_suggestions enable row level security;
alter table public.announcements enable row level security;
alter table public.support_tickets enable row level security;
alter table public.risk_limits enable row level security;
alter table public.risk_snapshots enable row level security;
alter table public.audit_logs enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.system_settings enable row level security;

-- Public read policies for catalog & market data
create policy "public_read_universities" on public.universities for select using (true);
create policy "public_read_colleges" on public.colleges for select using (true);
create policy "public_read_departments" on public.departments for select using (true);
create policy "public_read_categories" on public.categories for select using (status = 'ACTIVE');
create policy "public_read_markets" on public.markets for select using (status <> 'DRAFT' or public.is_active_admin());
create policy "public_read_outcomes" on public.market_outcomes for select using (true);
create policy "public_read_prices" on public.market_prices for select using (true);
create policy "public_read_price_history" on public.market_price_history for select using (true);
create policy "public_read_announcements" on public.announcements for select using (is_published = true);

-- Own-row policies for user data (writes go through backend service role)
create policy "own_profile_select" on public.profiles for select to authenticated using (id = auth.uid() or public.is_active_admin());
create policy "own_wallet_select" on public.wallets for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_ledger_select" on public.wallet_ledger for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_positions_select" on public.market_positions for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_trades_select" on public.trades for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_deposits_select" on public.deposits for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_withdrawals_select" on public.withdrawals for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_notifications_select" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "own_watchlist_all" on public.watchlists for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own_suggestions_select" on public.market_suggestions for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_disputes_select" on public.disputes for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_tickets_select" on public.support_tickets for select to authenticated using (user_id = auth.uid() or public.is_active_admin());
create policy "own_admin_roles_select" on public.admin_roles for select to authenticated using (user_id = auth.uid() or public.is_active_admin());

-- Replace legacy auth.users signup trigger so new signups cleanly create profiles & wallets
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, 'user'), '@', 1)
    )
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = coalesce(public.profiles.full_name, excluded.full_name);

  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 10. SEED DATA: FUNAAB, 7 COLLEGES, CATEGORIES, DEFAULT RISK LIMITS
-- ----------------------------------------------------------------------------
insert into public.universities (code, name, short_name)
values ('FUNAAB', 'Federal University of Agriculture, Abeokuta', 'FUNAAB')
on conflict (code) do nothing;

with funaab as (select id from public.universities where code = 'FUNAAB' limit 1)
insert into public.colleges (university_id, code, name)
select funaab.id, c.code, c.name
from funaab,
(values
  ('COLENG', 'College of Engineering'),
  ('COLPHYS', 'College of Physical Sciences'),
  ('COLCOMPS', 'College of Computing and Digital Technology'),
  ('COLBIOS', 'College of Biosciences'),
  ('COLERM', 'College of Environmental Resources Management'),
  ('COLANIM', 'College of Animal Science and Livestock Production'),
  ('COLPLANT', 'College of Plant Science and Crop Production')
) as c(code, name)
on conflict (university_id, code) do nothing;

insert into public.categories (slug, name, description, icon, display_order) values
  ('elections', 'Elections', 'FUNAAB SUG, college, and departmental elections', 'how_to_vote', 1),
  ('sports', 'Sports', 'Inter-university, inter-college football, basketball, and athletics', 'sports_soccer', 2),
  ('entertainment', 'Entertainment', 'Mr & Miss FUNAAB, Literary Night, talent shows, and cultural events', 'celebration', 3),
  ('fashion', 'Fashion', 'Fashion showcases, best-dressed, and modelling competitions', 'checkroom', 4),
  ('campus-life', 'Campus Life', 'University announcements, academic calendars, and verifiable campus events', 'school', 5)
on conflict (slug) do nothing;

insert into public.risk_limits (scope, approved_risk_capital_kobo, amber_threshold_pct, red_threshold_pct)
values ('GLOBAL', 500000000, 70.00, 90.00)
on conflict (scope) do nothing;

insert into public.system_settings (key, value) values
  ('payments_mode', '{"mode":"sandbox","label":"CampusX Sandbox Credits (Non-Monetary)"}'::jsonb),
  ('election_campaign', '{"title":"FUNAAB SUG Elections","countdownDays":96,"targetDate":null}'::jsonb)
on conflict (key) do nothing;
