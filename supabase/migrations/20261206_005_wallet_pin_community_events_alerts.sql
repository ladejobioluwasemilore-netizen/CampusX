-- ============================================================================
-- CAMPUS X 2.0 — WALLET PIN, COMMUNITY POSTS, CAMPUS EVENTS & PRICE ALERTS
-- ============================================================================

-- 1. Server-side hashed Wallet PIN
alter table public.wallets add column if not exists wallet_pin_hash text;

-- 2. Community Posts & Event Stories
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id uuid references public.markets(id) on delete set null,
  market_title text,
  event_title text,
  body text not null,
  images jsonb not null default '[]'::jsonb,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_community_posts_created on public.community_posts(created_at desc);
alter table public.community_posts enable row level security;
drop policy if exists community_posts_read on public.community_posts;
create policy community_posts_read on public.community_posts for select using (hidden = false);
drop policy if exists community_posts_insert on public.community_posts;
create policy community_posts_insert on public.community_posts for insert with check (auth.uid() = user_id);

-- 3. Campus Event Calendar
create table if not exists public.campus_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Campus',
  college text not null default 'Campus-wide',
  event_date timestamptz not null,
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_campus_events_date on public.campus_events(event_date asc);
alter table public.campus_events enable row level security;
drop policy if exists campus_events_read on public.campus_events;
create policy campus_events_read on public.campus_events for select using (true);

-- 4. Price Alerts
create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id uuid not null references public.markets(id) on delete cascade,
  outcome_label text not null,
  direction text not null check (direction in ('ABOVE', 'BELOW', 'above', 'below')),
  target_pct numeric(6,2) not null,
  active boolean not null default true,
  triggered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_price_alerts_market on public.price_alerts(market_id, active);
alter table public.price_alerts enable row level security;
drop policy if exists price_alerts_own on public.price_alerts;
create policy price_alerts_own on public.price_alerts for all using (auth.uid() = user_id);
