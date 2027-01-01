-- First recorded migration. This is the safe replay for an EMPTY project,
-- not a copy of the prototype's public policies. Fail on an existing table:
-- a missing history record must be reconciled rather than silently accepted.
begin;
create table public.screamsheets (
  id text primary key,
  title text not null,
  template text not null,
  branding jsonb not null,
  settings jsonb not null,
  blocks jsonb not null,
  created_at bigint not null
);
alter table public.screamsheets enable row level security;
revoke all on table public.screamsheets from public, anon, authenticated;
grant select, insert, delete on table public.screamsheets to service_role;
commit;
