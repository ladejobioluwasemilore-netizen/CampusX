-- ============================================================================
-- CAMPUS X 2.0 — SEED STARTER MARKETS IN POSTGRESQL (SINGLE SOURCE OF TRUTH)
-- ============================================================================

do $$
declare
  v_cat_fashion uuid;
  v_cat_elections uuid;
  v_cat_sports uuid;
  v_cat_ent uuid;
  v_cat_campus uuid;
  v_mid uuid;
  v_o1 uuid;
  v_o2 uuid;
  v_o3 uuid;
  b numeric := 100;
begin
  select id into v_cat_fashion from public.categories where slug = 'fashion' limit 1;
  select id into v_cat_elections from public.categories where slug = 'elections' limit 1;
  select id into v_cat_sports from public.categories where slug = 'sports' limit 1;
  select id into v_cat_ent from public.categories where slug = 'entertainment' limit 1;
  select id into v_cat_campus from public.categories where slug = 'campus-life' limit 1;

  -- 1. Mr FUNAAB 2026/2027 (64% / 36%)
  if not exists (select 1 from public.markets where title = 'Who will emerge as Mr FUNAAB 2026/2027?') then
    insert into public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, total_volume_kobo, closes_at, resolution_criteria, resolution_source, metadata)
    values (
      'Who will emerge as Mr FUNAAB 2026/2027?',
      'The campus personality contest and the candidate who will be announced as the overall winner.',
      v_cat_fashion, 'fashion', 'BINARY', 'OPEN', b, 200, 12840000,
      now() + interval '28 days',
      'The market resolves YES for the named candidate only when the official organisers announce that candidate as the overall winner.',
      'Official event organisers / published final result',
      '{"college":"All colleges"}'::jsonb
    ) returning id into v_mid;

    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 0, 'YES', 'YES', b * ln(0.64), b * ln(0.64)) returning id into v_o1;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 1, 'NO', 'NO', b * ln(0.36), b * ln(0.36)) returning id into v_o2;

    insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
    values (v_mid, v_o1, 0.64, 0.64, 1.5625), (v_mid, v_o2, 0.36, 0.36, 2.7778);
    insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
    values (v_mid, v_o1, 0.64, 0.64, 0.64, 0.64);
  end if;

  -- 2. SUG President (Candidate 1 58% / Candidate 2 42%)
  if not exists (select 1 from public.markets where title = 'Who will become the next SUG President?') then
    insert into public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, total_volume_kobo, closes_at, resolution_criteria, resolution_source, is_election, college_code, position_title, countdown_days, metadata)
    values (
      'Who will become the next SUG President?',
      'Follow the race for the Student Union Government presidency at FUNAAB.',
      v_cat_elections, 'elections', 'ELECTION', 'OPEN', b, 200, 28670000,
      now() + interval '96 days',
      'Resolves for the candidate officially declared elected as SUG President by the recognised university election authority.',
      'Official FUNAAB / SUG election result',
      true, 'SUG', 'SUG President', 96, '{"college":"SUG"}'::jsonb
    ) returning id into v_mid;

    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 0, 'CANDIDATE_1', 'Candidate 1', b * ln(0.58), b * ln(0.58)) returning id into v_o1;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 1, 'CANDIDATE_2', 'Candidate 2', b * ln(0.42), b * ln(0.42)) returning id into v_o2;

    insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
    values (v_mid, v_o1, 0.58, 0.58, 1.7241), (v_mid, v_o2, 0.42, 0.42, 2.3810);
    insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
    values (v_mid, v_o1, 0.58, 0.58, 0.58, 0.58);
  end if;

  -- 3. COLPHYS Inter-College Games (47% / 53%)
  if not exists (select 1 from public.markets where title = 'Will COLPHYS top the inter-college games?') then
    insert into public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, total_volume_kobo, closes_at, resolution_criteria, resolution_source, is_sports, college_code, metadata)
    values (
      'Will COLPHYS top the inter-college games?',
      'A campus sports market following the overall inter-college games standings.',
      v_cat_sports, 'sports', 'SPORTS', 'OPEN', b, 200, 9340000,
      now() + interval '19 days',
      'Resolves YES if COLPHYS is officially ranked first in the final overall medal or points table published by the organisers.',
      'Official inter-college games standings',
      true, 'COLPHYS', '{"college":"COLPHYS"}'::jsonb
    ) returning id into v_mid;

    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 0, 'YES', 'YES', b * ln(0.47), b * ln(0.47)) returning id into v_o1;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 1, 'NO', 'NO', b * ln(0.53), b * ln(0.53)) returning id into v_o2;

    insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
    values (v_mid, v_o1, 0.47, 0.47, 2.1277), (v_mid, v_o2, 0.53, 0.53, 1.8868);
    insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
    values (v_mid, v_o1, 0.47, 0.47, 0.47, 0.47);
  end if;

  -- 4. Literary Night (72% / 28%)
  if not exists (select 1 from public.markets where title = 'Will Literary Night hold before semester break?') then
    insert into public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, total_volume_kobo, closes_at, resolution_criteria, resolution_source, metadata)
    values (
      'Will Literary Night hold before semester break?',
      'A market about whether the announced Literary Night event takes place before the semester break.',
      v_cat_ent, 'entertainment', 'BINARY', 'OPEN', b, 200, 11820000,
      now() + interval '22 days',
      'Resolves YES if the event takes place before the officially published semester break date.',
      'Official event announcement and university academic calendar',
      '{"college":"Campus-wide"}'::jsonb
    ) returning id into v_mid;

    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 0, 'YES', 'YES', b * ln(0.72), b * ln(0.72)) returning id into v_o1;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 1, 'NO', 'NO', b * ln(0.28), b * ln(0.28)) returning id into v_o2;

    insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
    values (v_mid, v_o1, 0.72, 0.72, 1.3889), (v_mid, v_o2, 0.28, 0.28, 3.5714);
    insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
    values (v_mid, v_o1, 0.72, 0.72, 0.72, 0.72);
  end if;

  -- 5. Next Campus Derby (Home 44% / Draw 27% / Away 29%)
  if not exists (select 1 from public.markets where title = 'Will the home team win the next campus derby?') then
    insert into public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, total_volume_kobo, closes_at, resolution_criteria, resolution_source, is_sports, metadata)
    values (
      'Will the home team win the next campus derby?',
      'A three-way market for the next published inter-college football fixture.',
      v_cat_sports, 'sports', 'SPORTS', 'OPEN', b, 200, 19450000,
      now() + interval '8 days',
      'Resolves according to the official full-time result.',
      'Official match result / competition organiser',
      true, '{"college":"Inter-college"}'::jsonb
    ) returning id into v_mid;

    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 0, 'HOME', 'Home', b * ln(0.44), b * ln(0.44)) returning id into v_o1;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 1, 'DRAW', 'Draw', b * ln(0.27), b * ln(0.27)) returning id into v_o2;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 2, 'AWAY', 'Away', b * ln(0.29), b * ln(0.29)) returning id into v_o3;

    insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
    values (v_mid, v_o1, 0.44, 0.44, 2.2727), (v_mid, v_o2, 0.27, 0.27, 3.7037), (v_mid, v_o3, 0.29, 0.29, 3.4483);
    insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
    values (v_mid, v_o1, 0.44, 0.44, 0.44, 0.44);
  end if;

  -- 6. Inter-College Debate (53% / 47%)
  if not exists (select 1 from public.markets where title = 'Which college will win the inter-college debate?') then
    insert into public.markets (title, description, category_id, category_slug, market_type, status, liquidity_b, fee_bps, total_volume_kobo, closes_at, resolution_criteria, resolution_source, metadata)
    values (
      'Which college will win the inter-college debate?',
      'A market on the official winner of the inter-college debate challenge.',
      v_cat_campus, 'campus-life', 'BINARY', 'OPEN', b, 200, 4870000,
      now() + interval '26 days',
      'Resolves according to the final winner announced by the official debate organisers.',
      'Official debate competition result',
      '{"college":"All colleges"}'::jsonb
    ) returning id into v_mid;

    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 0, 'YES', 'YES', b * ln(0.53), b * ln(0.53)) returning id into v_o1;
    insert into public.market_outcomes (market_id, outcome_index, code, label, initial_q, net_shares)
    values (v_mid, 1, 'NO', 'NO', b * ln(0.47), b * ln(0.47)) returning id into v_o2;

    insert into public.market_prices (market_id, outcome_id, price, probability, decimal_odds)
    values (v_mid, v_o1, 0.53, 0.53, 1.8868), (v_mid, v_o2, 0.47, 0.47, 2.1277);
    insert into public.market_price_history (market_id, outcome_id, prev_price, new_price, prev_probability, new_probability)
    values (v_mid, v_o1, 0.53, 0.53, 0.53, 0.53);
  end if;
end $$;
