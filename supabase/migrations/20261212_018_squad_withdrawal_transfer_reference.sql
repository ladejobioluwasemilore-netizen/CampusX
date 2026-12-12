ALTER TABLE public.withdrawals
  ADD COLUMN IF NOT EXISTS provider_reference text;

CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_provider_reference_key
  ON public.withdrawals (provider_reference)
  WHERE provider_reference IS NOT NULL;
