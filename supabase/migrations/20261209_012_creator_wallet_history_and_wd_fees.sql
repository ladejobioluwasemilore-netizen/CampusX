-- ============================================================================
-- CAMPUS X 2.0 — CREATOR WALLET: ADD WITHDRAWAL FEES & FULL HISTORICAL BACKFILL
-- ============================================================================

alter table public.creator_wallet
  add column if not exists total_withdrawal_fees_kobo bigint not null default 0 check (total_withdrawal_fees_kobo >= 0);

alter table public.creator_wallet_ledger
  drop constraint if exists creator_wallet_ledger_source_type_check;

alter table public.creator_wallet_ledger
  add constraint creator_wallet_ledger_source_type_check
  check (source_type in (
    'TRADE_FEE', 'SELL_DEDUCTION', 'TRADE_LOSS', 'WITHDRAWAL_FEE',
    'WITHDRAWAL_RESERVE', 'WITHDRAWAL_RELEASE', 'WITHDRAWAL_PAYOUT'
  ));

do $$
declare
  r record;
  v_bal bigint := 0;
begin
  insert into public.creator_wallet (id) values ('CREATOR_TREASURY') on conflict (id) do nothing;
  select coalesce(available_kobo, 0) into v_bal from public.creator_wallet where id = 'CREATOR_TREASURY' for update;

  -- Backfill past withdrawal fees from approved/completed withdrawals
  for r in
    select w.id, w.user_id, w.fee_kobo, w.reference, coalesce(w.reviewed_at, w.created_at) as ev_at
    from public.withdrawals w
    where w.status in ('APPROVED', 'COMPLETED') and w.fee_kobo > 0
    order by coalesce(w.reviewed_at, w.created_at) asc
  loop
    if not exists (select 1 from public.creator_wallet_ledger where idempotency_key = 'cw_wdfee:' || r.id::text) then
      v_bal := v_bal + r.fee_kobo;
      insert into public.creator_wallet_ledger
        (source_type, direction, amount_kobo, balance_after_kobo, reference, user_id, idempotency_key, metadata, created_at)
      values (
        'WITHDRAWAL_FEE',
        'CREDIT',
        r.fee_kobo,
        v_bal,
        coalesce(r.reference, 'wd_' || r.id::text),
        r.user_id,
        'cw_wdfee:' || r.id::text,
        jsonb_build_object('backfilled', true, 'withdrawalId', r.id),
        r.ev_at
      );
      update public.creator_wallet
      set available_kobo = v_bal,
          total_withdrawal_fees_kobo = total_withdrawal_fees_kobo + r.fee_kobo,
          updated_at = now()
      where id = 'CREATOR_TREASURY';
    end if;
  end loop;
end $$;
