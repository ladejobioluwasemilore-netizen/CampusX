-- ============================================================================
-- CAMPUS X 2.0 — SEED HOSTEL HALLS DEBATE COMPETITION MARKETS
-- Source: FUNAABSU Literary Week 2026 ("Beyond Borders, Beyond Ballots")
--         Office of the General Secretary / Literary & Debating Society
-- Format: 5 Hall Verbal Clashes; 4 halls with the highest points qualify
--         for the semi-final, leading to the Final (Winner 5 / Winner 6).
-- ============================================================================

do $$
declare
  v_cat_id uuid;
  v_mid uuid;
  v_o_yes uuid;
  v_o_no uuid;
  v_o_id uuid;
  b numeric := 120;
  rec record;
  hall_rec record;
  v_title text;
  v_desc text;
  v_criteria text;
  v_p_no numeric;
  v_champ_title text := 'Which Hostel Hall will win the FUNAABSU Literary Week 2026 Debate Competition?';
  v_champ_p numeric := 0.10;
begin
  select id into v_cat_id
  from public.categories
  where slug in ('campus-life', 'academic')
  order by case when slug = 'campus-life' then 0 else 1 end
  limit 1;

  -- 1) Five Round-1 Hall Verbal Clash Fixtures (Binary Markets)
  for rec in
    select *
    from (
      values
        (1, 'UK A,B,E',          'Old NEEDS A,B Female', 0.54::numeric),
        (2, 'UK C,D',            'New NEEDS C Female', 0.52::numeric),
        (3, 'UK Extension 1,2',  'Marble A,B',         0.51::numeric),
        (4, 'Needs A,B',         'Marble C,D',         0.53::numeric),
        (5, 'Needs C,D,E',       'Iyat A,B,C',         0.50::numeric)
    ) as t(clash_num, hall_a, hall_b, p_yes)
  loop
    v_title := format('Hall Debate Clash %s: Will %s defeat %s?', rec.clash_num, rec.hall_a, rec.hall_b);

    if not exists (select 1 from public.markets where title = v_title) then
      v_p_no := 1.0 - rec.p_yes;
      v_desc := format(
        'FUNAABSU Literary Week 2026 ("Beyond Borders, Beyond Ballots") — Hostel Halls Debate Competition, Verbal Clash %s: %s vs %s. Format: 4 halls with the highest points qualify for the semi-final.',
        rec.clash_num, rec.hall_a, rec.hall_b
      );
      v_criteria := format(
        'Resolves YES if %s is officially declared winner of Verbal Clash %s over %s by the FUNAABSU Literary & Debating Society; resolves NO otherwise.',
        rec.hall_a, rec.clash_num, rec.hall_b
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
        'campus-life',
        'BINARY',
        'OPEN',
        b,
        200,
        10000,
        0,
        '2026-12-16T23:59:59Z'::timestamptz,
        v_criteria,
        'FUNAABSU Literary & Debating Society / Office of the General Secretary',
        'HOSTEL',
        jsonb_build_object(
          'competition', 'FUNAABSU Literary Week 2026 — Hall Fixtures',
          'theme', 'Beyond Borders, Beyond Ballots',
          'fixture', format('Verbal Clash %s', rec.clash_num),
          'hallA', rec.hall_a,
          'hallB', rec.hall_b
        )
      )
      returning id into v_mid;

      insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
      values (v_mid, 0, 'YES', rec.hall_a, b * ln(rec.p_yes), b * ln(rec.p_yes))
      returning id into v_o_yes;

      insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
      values (v_mid, 1, 'NO', rec.hall_b, b * ln(v_p_no), b * ln(v_p_no))
      returning id into v_o_no;

      insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
      values
        (v_mid, v_o_yes, rec.p_yes, rec.p_yes, round(1.0 / rec.p_yes, 4)),
        (v_mid, v_o_no,  v_p_no,    v_p_no,    round(1.0 / v_p_no, 4));

      insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
      values
        (v_mid, v_o_yes, rec.p_yes, rec.p_yes, rec.p_yes, rec.p_yes),
        (v_mid, v_o_no,  v_p_no,    v_p_no,    v_p_no,    v_p_no);
    end if;
  end loop;

  -- 2) Overall Hostel Halls Debate Champion (10-Outcome Multi Market)
  if not exists (select 1 from public.markets where title = v_champ_title) then
    insert into public.markets (
      title, description, category_id, category_slug, market_type, status,
      liquidity_b, fee_bps, settlement_value_kobo, total_volume_kobo, closes_at,
      resolution_criteria, resolution_source, college_code, metadata
    )
    values (
      v_champ_title,
      'FUNAABSU Literary Week 2026 ("Beyond Borders, Beyond Ballots") — Predict which hostel hall will win the overall Debate Competition crown after the 5 Verbal Clashes, Semi-Finals (top 4 halls by points), and Final.',
      v_cat_id,
      'campus-life',
      'MULTI_OUTCOME',
      'OPEN',
      200,
      200,
      10000,
      0,
      '2026-12-20T23:59:59Z'::timestamptz,
      'Resolves to the hostel hall officially crowned champion of the FUNAABSU Literary Week 2026 Hall Debate Competition.',
      'FUNAABSU Literary & Debating Society / Office of the General Secretary',
      'HOSTEL',
      jsonb_build_object(
        'competition', 'FUNAABSU Literary Week 2026 — Hall Fixtures',
        'theme', 'Beyond Borders, Beyond Ballots',
        'format', '4 halls with the highest point qualifies for the semi-final'
      )
    )
    returning id into v_mid;

    for hall_rec in
      select *
      from (
        values
          (0, 'UK_ABE',       'UK A,B,E'),
          (1, 'OLD_NEEDS_AB', 'Old NEEDS A,B Female'),
          (2, 'UK_CD',        'UK C,D'),
          (3, 'NEW_NEEDS_C',  'New NEEDS C Female'),
          (4, 'UK_EXT_12',    'UK Extension 1,2'),
          (5, 'MARBLE_AB',    'Marble A,B'),
          (6, 'NEEDS_AB',     'Needs A,B'),
          (7, 'MARBLE_CD',    'Marble C,D'),
          (8, 'NEEDS_CDE',    'Needs C,D,E'),
          (9, 'IYAT_ABC',     'Iyat A,B,C')
      ) as h(idx, code, label)
    loop
      insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
      values (v_mid, hall_rec.idx, hall_rec.code, hall_rec.label, 200 * ln(v_champ_p), 200 * ln(v_champ_p))
      returning id into v_o_id;

      insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
      values (v_mid, v_o_id, v_champ_p, v_champ_p, round(1.0 / v_champ_p, 4));

      insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
      values (v_mid, v_o_id, v_champ_p, v_champ_p, v_champ_p, v_champ_p);
    end loop;
  end if;
end $$;
