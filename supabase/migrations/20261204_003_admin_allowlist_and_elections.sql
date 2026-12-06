-- ============================================================================
-- CAMPUS X 2.0 — ADMIN ALLOWLIST (VERIFIED IDENTIFIERS), ELECTIONS & SUPPORT
-- ============================================================================

-- 1. Server-side Administrator Allowlist (matched by verified email or user_id, never editable username)
create table if not exists public.admin_allowlist (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique, -- e.g. Jossy08, Digimide00, Farid10, Awwa_1, Honey13, Yusuph24
  title text not null,
  assigned_role text not null check (assigned_role in ('SUPER_ADMIN', 'CEO', 'BACKEND_DEV', 'FINANCIAL_EXPERT', 'PRODUCT_MANAGER', 'PR_MANAGER', 'SPORTS_ANALYST')),
  verified_user_id uuid references auth.users(id) on delete set null,
  verified_email text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_allowlist enable row level security;

-- Seed the 6 initial named administrator slots (email/user_id bound via SUPER_ADMIN or env)
insert into public.admin_allowlist (handle, title, assigned_role) values
  ('Jossy08', 'CEO & Front-end Developer', 'CEO'),
  ('Digimide00', 'Senior Back-end Developer', 'BACKEND_DEV'),
  ('Farid10', 'Financial Expert', 'FINANCIAL_EXPERT'),
  ('Awwa_1', 'Product Manager', 'PRODUCT_MANAGER'),
  ('Honey13', 'PR Manager', 'PR_MANAGER'),
  ('Yusuph24', 'Sports Market Analyst', 'SPORTS_ANALYST')
on conflict (handle) do update set
  title = excluded.title,
  assigned_role = excluded.assigned_role;

-- 2. Election & Sports Market Extensions on public.markets
alter table public.markets add column if not exists is_election boolean not null default false;
alter table public.markets add column if not exists is_sports boolean not null default false;
alter table public.markets add column if not exists college_code text;
alter table public.markets add column if not exists position_title text;
alter table public.markets add column if not exists election_date timestamptz;
alter table public.markets add column if not exists countdown_days integer;
alter table public.markets add column if not exists metadata jsonb not null default '{}'::jsonb;

-- 3. Candidate / Outcome Metadata (photos, department, manifesto, team info)
alter table public.market_outcomes add column if not exists image_url text;
alter table public.market_outcomes add column if not exists metadata jsonb not null default '{}'::jsonb;

-- 4. Account Closure Requests
create table if not exists public.account_closure_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.account_closure_requests enable row level security;
drop policy if exists closure_select_own on public.account_closure_requests;
create policy closure_select_own on public.account_closure_requests for select using (auth.uid() = user_id);
drop policy if exists closure_insert_own on public.account_closure_requests;
create policy closure_insert_own on public.account_closure_requests for insert with check (auth.uid() = user_id);
