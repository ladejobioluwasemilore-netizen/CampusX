ALTER TABLE public.wallets
  ADD COLUMN IF NOT EXISTS referral_points_kobo bigint NOT NULL DEFAULT 0;

ALTER TABLE public.market_positions
  ADD COLUMN IF NOT EXISTS referral_funded_kobo bigint NOT NULL DEFAULT 0;
