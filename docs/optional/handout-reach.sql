-- Optional. Separate from the Campaign Studio migration chain. Run only with
-- approval for the target environment. No request log or public reporting API.
begin;
create schema if not exists reach_private;
revoke all on schema reach_private from public, anon, authenticated;
create table if not exists reach_private.handout_reach (
  day date not null,
  action text not null check (action in ('guide','open','export','copy')),
  source text not null check (source in ('discord','downlink','nexus','directory','player','search','guide','unknown')),
  place text not null check (place in ('text','newspaper','email','fantasy','handout','session','proclamation','workspace')),
  hits bigint not null, finishes bigint not null, firsts bigint not null,
  primary key (day, action, source, place)
);
alter table reach_private.handout_reach enable row level security;
revoke all on reach_private.handout_reach from public, anon, authenticated;

create or replace function public.increment_handout_reach(
  p_action text, p_source text, p_place text, p_milestone text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_milestone not in ('none','place','tab')
     or (p_action in ('open','guide') and (p_milestone <> 'none' or p_place = 'workspace'))
     or (p_action = 'guide' and p_place = 'proclamation') then
    raise exception 'Invalid counter';
  end if;
  insert into reach_private.handout_reach as counters
    (day, action, source, place, hits, finishes, firsts)
  values
    ((now() at time zone 'UTC')::date, p_action, p_source, p_place,
     1, (p_milestone <> 'none')::int, (p_milestone = 'tab')::int)
  on conflict (day, action, source, place) do update
    set hits = counters.hits + 1,
        finishes = counters.finishes + excluded.finishes,
        firsts = counters.firsts + excluded.firsts;
end;
$$;
revoke all on function public.increment_handout_reach(text,text,text,text) from public, anon, authenticated;
grant execute on function public.increment_handout_reach(text,text,text,text) to service_role;
commit;
