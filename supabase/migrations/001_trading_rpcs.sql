-- CampusX Production Trading & Market Governance Migration
-- Run in Supabase SQL Editor after campusx-setup.sql and shared-markets-setup.sql

-- 1. Wallet balance column on profiles (in kobo to avoid floating point issues)
alter table public.profiles add column if not exists balance_kobo bigint not null default 0;

-- 2. Positions table for atomic server-side trade settlement
create table if not exists public.positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  market_id text not null,
  outcome text not null check (outcome in ('Yes', 'No')),
  stake_kobo bigint not null check (stake_kobo >= 10000),
  entry_odds numeric(8,4) not null check (entry_odds > 1.0),
  potential_payout_kobo bigint not null,
  payout_kobo bigint not null default 0,
  status text not null default 'Open' check (status in ('Open', 'Won', 'Lost', 'Sold', 'Voided')),
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create index if not exists idx_positions_user on public.positions(user_id, created_at desc);
create index if not exists idx_positions_market on public.positions(market_id, status);

alter table public.positions enable row level security;
drop policy if exists "positions_select_own_or_admin" on public.positions;
create policy "positions_select_own_or_admin" on public.positions
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- 3. Market suggestions table
create table if not exists public.market_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  question text not null,
  category text not null default 'General',
  details text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.market_suggestions enable row level security;
drop policy if exists "suggestions_insert_own" on public.market_suggestions;
create policy "suggestions_insert_own" on public.market_suggestions
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "suggestions_select_own_or_admin" on public.market_suggestions;
create policy "suggestions_select_own_or_admin" on public.market_suggestions
  for select to authenticated using (auth.uid() = user_id or public.is_admin());

-- 4. Market price history table
create table if not exists public.market_price_history (
  id bigserial primary key,
  market_id text not null,
  yes_price numeric(8,4) not null check (yes_price > 1.0),
  no_price numeric(8,4) not null check (no_price > 1.0),
  recorded_at timestamptz not null default now()
);

create index if not exists idx_price_history_market on public.market_price_history(market_id, recorded_at desc);

alter table public.market_price_history enable row level security;
drop policy if exists "price_history_read_all" on public.market_price_history;
create policy "price_history_read_all" on public.market_price_history
  for select using (true);

-- 5. Overround / arbitrage validation helper
create or replace function public.check_no_arbitrage(p_yes_odds numeric, p_no_odds numeric)
returns boolean
language sql
immutable
as $$
  select p_yes_odds > 1.0 and p_no_odds > 1.0 and ((1.0 / p_yes_odds) + (1.0 / p_no_odds)) >= 0.999;
$$;

-- 6. Atomic trade placement RPC
create or replace function public.place_trade(
  p_market_id text,
  p_outcome text,
  p_stake_kobo bigint,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.positions%rowtype;
  v_balance bigint;
  v_odds numeric := 1.80;
  v_potential bigint;
  v_pos public.positions%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_outcome not in ('Yes', 'No') then
    raise exception 'Outcome must be Yes or No';
  end if;
  if p_stake_kobo is null or p_stake_kobo < 10000 then
    raise exception 'Minimum stake is 100 NGN (10000 kobo)';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing from public.positions where idempotency_key = p_idempotency_key;
    if found then
      return to_jsonb(v_existing);
    end if;
  end if;

  select balance_kobo into v_balance from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'User profile not found';
  end if;
  if v_balance < p_stake_kobo then
    raise exception 'Insufficient wallet balance';
  end if;

  v_potential := round(p_stake_kobo * v_odds);

  update public.profiles
  set balance_kobo = balance_kobo - p_stake_kobo
  where id = v_uid;

  insert into public.positions (
    user_id, market_id, outcome, stake_kobo, entry_odds, potential_payout_kobo, idempotency_key
  ) values (
    v_uid, p_market_id, p_outcome, p_stake_kobo, v_odds, v_potential, p_idempotency_key
  )
  returning * into v_pos;

  return to_jsonb(v_pos);
end;
$$;

-- 7. Atomic market resolution RPC (admin only)
create or replace function public.resolve_market(
  p_market_id text,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pos record;
  v_settled int := 0;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_outcome not in ('Yes', 'No') then
    raise exception 'Outcome must be Yes or No';
  end if;

  for v_pos in
    select * from public.positions
    where market_id = p_market_id and status = 'Open'
    for update
  loop
    if v_pos.outcome = p_outcome then
      update public.positions
      set status = 'Won', payout_kobo = v_pos.potential_payout_kobo, settled_at = now()
      where id = v_pos.id;

      update public.profiles
      set balance_kobo = balance_kobo + v_pos.potential_payout_kobo
      where id = v_pos.user_id;
    else
      update public.positions
      set status = 'Lost', payout_kobo = 0, settled_at = now()
      where id = v_pos.id;
    end if;
    v_settled := v_settled + 1;
  end loop;

  return jsonb_build_object('market_id', p_market_id, 'outcome', p_outcome, 'settled_count', v_settled);
end;
$$;

revoke execute on function public.place_trade(text, text, bigint, text) from public, anon;
revoke execute on function public.resolve_market(text, text) from public, anon;
grant execute on function public.place_trade(text, text, bigint, text) to authenticated;
grant execute on function public.resolve_market(text, text) to authenticated;
