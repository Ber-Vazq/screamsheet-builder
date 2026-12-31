-- Empty Supabase projects only. Run once, BEFORE the numbered migrations.
-- Fail if the base table already exists rather than changing an existing library.
begin;
create table public.screamsheets (
  id text primary key,
  title text not null,
  template text not null,
  branding jsonb not null,
  settings jsonb not null,
  blocks jsonb not null,
  created_at bigint not null,
  owner_key text
);
alter table public.screamsheets enable row level security;
revoke all on table public.screamsheets from public, anon, authenticated;
grant select, insert, update, delete on table public.screamsheets to service_role;
commit;
