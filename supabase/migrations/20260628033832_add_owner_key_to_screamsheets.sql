-- Preserve the nullable owner of legacy sheets and the deployed library index.
alter table public.screamsheets add column if not exists owner_key text;
create index if not exists idx_screamsheets_owner_key on public.screamsheets (owner_key);
