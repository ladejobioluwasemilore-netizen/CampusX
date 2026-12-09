-- ============================================================================
-- CAMPUS X 2.0 — SET ₦95 SHARED POOL (₦9.50/HOSTEL) FOR HALL DEBATE CHAMPION
-- ============================================================================

update public.markets
set settlement_value_kobo = 9500,
    updated_at = now()
where title = 'Which Hostel Hall will win the FUNAABSU Literary Week 2026 Debate Competition?';
