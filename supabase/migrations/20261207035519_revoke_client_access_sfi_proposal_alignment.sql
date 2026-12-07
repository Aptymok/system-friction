-- Reproduce the already-applied production ACL correction from Supabase migration 20261207035519.
-- Client roles must not access this internal alignment table directly; authorized server-side
-- writers use the service role after application-level actor governance.
REVOKE ALL PRIVILEGES ON TABLE public.sfi_proposal_alignment FROM PUBLIC, anon, authenticated;
