-- ============================================================================
-- CAMPUS X 2.0 — SUPER ADMIN CREATOR TREASURY WALLET
-- Captures transactional fees, sell-share deductions, and user trade losses.
-- ============================================================================

create table if not exists public.creator_wallet (
  id text primary key default 'CREATOR_TREASURY',
  available_kobo bigint not null default 0 check (available_kobo >= 0),
  total_fees_kobo bigint not null default 0 check (total_fees_kobo >= 0),
  total_sell_deductions_kobo bigint not null default 0 check (total_sell_deductions_kobo >= 0),
  total_trade_losses_kobo bigint not null default 0 check (total_trade_losses_kobo >= 0),
  total_withdrawn_kobo bigint not null default 0 check (total_withdrawn_kobo >= 0),
  updated_at timestamptz not null default now()
);

insert into public.creator_wallet (id)
values ('CREATOR_TREASURY')
on conflict (id) do nothing;

create table if not exists public.creator_wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in (
    'TRADE_FEE', 'SELL_DEDUCTION', 'TRADE_LOSS',
    'WITHDRAWAL_RESERVE', 'WITHDRAWAL_RELEASE', 'WITHDRAWAL_PAYOUT'
  )),
  direction text not null check (direction in ('CREDIT', 'DEBIT')),
  amount_kobo bigint not null check (amount_kobo > 0),
  balance_after_kobo bigint not null check (balance_after_kobo >= 0),
  reference text not null,
  market_id uuid references public.markets(id) on delete set null,
  trade_id uuid references public.trades(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  idempotency_key text unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_creator_wallet_ledger_created
  on public.creator_wallet_ledger(created_at desc);

-- Backfill existing trade fees & sell deductions idempotently
do $$
declare
  r record;
  v_bal bigint;
begin
  select available_kobo into v_bal from public.creator_wallet where id = 'CREATOR_TREASURY' for update;

  for r in
    select tf.trade_id, tf.market_id, tf.user_id, tf.fee_kobo, t.side, t.created_at
    from public.trade_fees tf
    join public.trades t on t.id = tf.trade_id
    where tf.fee_kobo > 0
    order by tf.created_at asc
  loop
    if not exists (select 1 from public.creator_wallet_ledger where idempotency_key = 'cw_fee:' || r.trade_id::text)
       and not exists (select 1 from public.creator_wallet_ledger where idempotency_key = 'cw_sell:' || r.trade_id::text) then
      v_bal := v_bal + r.fee_kobo;
      insert into public.creator_wallet_ledger
        (source_type, direction, amount_kobo, balance_after_kobo, reference, market_id, trade_id, user_id, idempotency_key, metadata, created_at)
      values (
        case when r.side = 'SELL' then 'SELL_DEDUCTION' else 'TRADE_FEE' end,
        'CREDIT',
        r.fee_kobo,
        v_bal,
        'backfill_trade_' || r.trade_id::text,
        r.market_id,
        r.trade_id,
        r.user_id,
        case when r.side = 'SELL' then 'cw_sell:' || r.trade_id::text else 'cw_fee:' || r.trade_id::text end,
        jsonb_build_object('backfilled', true, 'side', r.side),
        r.created_at
      );
      if r.side = 'SELL' then
        update public.creator_wallet set available_kobo = v_bal, total_sell_deductions_kobo = total_sell_deductions_kobo + r.fee_kobo, updated_at = now() where id = 'CREATOR_TREASURY';
      else
        update public.creator_wallet set available_kobo = v_bal, total_fees_kobo = total_fees_kobo + r.fee_kobo, updated_at = now() where id = 'CREATOR_TREASURY';
      end if;
    end if;
  end loop;

  -- Backfill existing settled losing positions
  for r in
    select s.market_id, s.position_id, s.user_id, mp.total_cost_kobo, s.created_at
    from public.settlements s
    join public.market_positions mp on mp.id = s.position_id
    where s.settlement_type = 'WIN_PAYOUT' and s.payout_kobo = 0 and mp.total_cost_kobo > 0
    order by s.created_at asc
  loop
    if not exists (select 1 from public.creator_wallet_ledger where idempotency_key = 'cw_loss:' || r.market_id::text || ':' || r.position_id::text) then
      v_bal := v_bal + r.total_cost_kobo;
      insert into public.creator_wallet_ledger
        (source_type, direction, amount_kobo, balance_after_kobo, reference, market_id, user_id, idempotency_key, metadata, created_at)
      values (
        'TRADE_LOSS',
        'CREDIT',
        r.total_cost_kobo,
        v_bal,
        'backfill_loss_' || r.position_id::text,
        r.market_id,
        r.user_id,
        'cw_loss:' || r.market_id::text || ':' || r.position_id::text,
        jsonb_build_object('backfilled', true, 'positionId', r.position_id),
        r.created_at
      );
      update public.creator_wallet set available_kobo = v_bal, total_trade_losses_kobo = total_trade_losses_kobo + r.total_cost_kobo, updated_at = now() where id = 'CREATOR_TREASURY';
    end if;
  end loop;
end $$;
