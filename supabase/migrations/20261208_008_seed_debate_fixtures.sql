-- ============================================================================
-- CAMPUS X 2.0 — SEED ROUND 1 DEBATE FIXTURE MARKETS (VERBAL CLASH 1–5)
-- Algorithm: Bradley-Terry relative strength from existing LMSR debate markets
-- ============================================================================

do $$
declare
  v_cat_id uuid;
  v_mid uuid;
  v_o_yes uuid;
  v_o_no uuid;
  b numeric := 100;
  rec record;
  v_title text;
  v_desc text;
  v_criteria text;
  v_p_no numeric;
begin
  select id into v_cat_id
  from public.categories
  where slug in ('academic', 'campus-life')
  order by case when slug = 'academic' then 0 else 1 end
  limit 1;

  for rec in
    select *
    from (
      values
        (1, 'COLERM',   'COLVET',   0.61::numeric),
        (2, 'COLANIM',  'COLCOMPS', 0.36::numeric),
        (3, 'COLFHEC',  'COLENDS',  0.50::numeric),
        (4, 'COLBIOS',  'COLAMRUD', 0.59::numeric),
        (5, 'COLPLANT', 'COLPHYS',  0.49::numeric)
    ) as t(clash_num, college, opponent, p_yes)
  loop
    v_title := format('Will %s defeat %s in Verbal Clash %s?', rec.college, rec.opponent, rec.clash_num);

    if not exists (select 1 from public.markets where title = v_title) then
      v_p_no := 1.0 - rec.p_yes;
      v_desc := format(
        'FUNAABSU Literary Week 2026 — Collegiate Debate Fixtures (Round 1, Verbal Clash %s: %s vs %s). Predict whether %s will win this head-to-head debate fixture.',
        rec.clash_num, rec.college, rec.opponent, rec.college
      );
      v_criteria := format(
        'Resolves YES if %s is officially declared the winner of Verbal Clash %s against %s; resolves NO otherwise.',
        rec.college, rec.clash_num, rec.opponent
      );

      insert into public.markets (
        title, description, category_id, category_slug, market_type, status,
        liquidity_b, fee_bps, settlement_value_kobo, total_volume_kobo, closes_at,
        resolution_criteria, resolution_source, college_code, metadata
      )
      values (
        v_title,
        v_desc,
        v_cat_id,
        'academic',
        'BINARY',
        'OPEN',
        b,
        200,
        10000,
        0,
        '2026-12-09T23:59:59Z'::timestamptz,
        v_criteria,
        'FUNAABSU LITERARY WEEK 2026 / Literary & Debating Society',
        rec.college,
        jsonb_build_object('college', rec.college, 'opponent', rec.opponent, 'fixture', format('Verbal Clash %s', rec.clash_num))
      )
      returning id into v_mid;

      insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
      values (v_mid, 0, 'YES', 'YES', b * ln(rec.p_yes), b * ln(rec.p_yes))
      returning id into v_o_yes;

      insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
      values (v_mid, 1, 'NO', 'NO', b * ln(v_p_no), b * ln(v_p_no))
      returning id into v_o_no;

      insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
      values
        (v_mid, v_o_yes, rec.p_yes, rec.p_yes, round(1.0 / rec.p_yes, 4)),
        (v_mid, v_o_no,  v_p_no,    v_p_no,    round(1.0 / v_p_no, 4));

      insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
      values (v_mid, v_o_yes, rec.p_yes, rec.p_yes, rec.p_yes, rec.p_yes);
    end if;
  end loop;
end $$;
