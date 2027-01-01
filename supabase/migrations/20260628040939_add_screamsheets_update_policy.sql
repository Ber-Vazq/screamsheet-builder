-- This historical version originally allowed browser updates. On a fresh
-- replay grant the required update capability to the backend only. Never
-- recreate the retired public_update policy, even temporarily.
grant update on table public.screamsheets to service_role;
