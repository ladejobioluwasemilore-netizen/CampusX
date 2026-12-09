-- ============================================================================
-- CAMPUS X 2.0 — PREMIUM FEATURES: LIMIT ORDERS & REFERRAL TRACKING
-- ============================================================================

create table if not exists public.limit_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes(id) on delete cascade,
  side text not null check (side in ('BUY', 'SELL')),
  shares numeric(18, 6) not null check (shares > 0),
  target_price numeric(12, 8) not null check (target_price > 0 and target_price < 1),
  status text not null default 'OPEN' check (status in ('OPEN', 'FILLED', 'CANCELLED', 'EXPIRED')),
  filled_trade_id uuid references public.trades(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_limit_orders_market_open
  on public.limit_orders(market_id, status) where status = 'OPEN';

create index if not exists idx_limit_orders_user
  on public.limit_orders(user_id, created_at desc);

alter table public.profiles
  add column if not exists referred_by uuid references public.profiles(id) on delete set null;

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING', 'QUALIFIED', 'REWARDED')),
  reward_kobo bigint not null default 0,
  created_at timestamptz not null default now(),
  qualified_at timestamptz
);
