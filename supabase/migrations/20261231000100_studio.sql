-- Apply before switching the Vercel deployment. NULL keeps old links working.
-- Only the backend service role may access these objects.
begin;
alter table public.screamsheets add column if not exists embargo bigint;
alter table public.screamsheets add column if not exists trashed_at bigint;
comment on column public.screamsheets.embargo is 'NULL: shared, 0: GM only, positive: held in reveal queue since epoch ms';
create index if not exists studio_recent on public.screamsheets(owner_key, (coalesce(updated_at,created_at)) desc) where trashed_at is null;
create table if not exists public.studio_entries(
  owner_key text not null,slot text not null,label text not null,version integer not null,payload jsonb not null,
  primary key(owner_key,slot)
);
create table if not exists public.studio_revisions(
  id text primary key default gen_random_uuid()::text,owner_key text not null,sheet_id text not null,
  stamp bigint not null,label text not null,snapshot jsonb not null
);
create index if not exists studio_history on public.studio_revisions(owner_key,sheet_id,stamp desc);
alter table public.studio_entries enable row level security;
alter table public.studio_revisions enable row level security;
revoke all on public.studio_entries,public.studio_revisions from public,anon,authenticated;
grant select,insert,update,delete on public.studio_entries,public.studio_revisions to service_role;

create or replace function public.keep_handout_revision() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if old.owner_key is not null and old.template <> 'session-index' and
   (old.title,old.template,old.branding,old.settings,old.blocks) is distinct from
   (new.title,new.template,new.branding,new.settings,new.blocks) then
   insert into public.studio_revisions(owner_key,sheet_id,stamp,label,snapshot)
     values(old.owner_key,old.id,coalesce(old.updated_at,old.created_at),'',to_jsonb(old)-'owner_key'-'embargo'-'trashed_at');
   delete from public.studio_revisions where id in (
     select id from public.studio_revisions where owner_key=old.owner_key and sheet_id=old.id and label=''
     order by stamp desc,id desc offset 20);
 end if;
 return new;
end $$;
revoke all on function public.keep_handout_revision() from public,anon,authenticated;
grant execute on function public.keep_handout_revision() to service_role;
drop trigger if exists keep_handout_revision on public.screamsheets;
create trigger keep_handout_revision before update of title,template,branding,settings,blocks on public.screamsheets
  for each row execute function public.keep_handout_revision();

-- Withdraw old links from the public board without erasing the GM's record.
create or replace function public.withdraw_handout() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 update public.screamsheets s set
   blocks=(select jsonb_agg(case when b->>'type'='brief' and b->>'text'=new.id
     then b||'{"visibility":"hidden"}'::jsonb else b end order by n)
     from jsonb_array_elements(s.blocks) with ordinality t(b,n)),
   settings=case when settings->>'onStage'=new.id then settings-'onStage' else settings end,
   updated_at=greatest(coalesce(updated_at,created_at)+1, floor(extract(epoch from clock_timestamp())*1000)::bigint)
 where s.owner_key=new.owner_key and s.template='session-index'
   and s.blocks @> jsonb_build_array(jsonb_build_object('type','brief','text',new.id));
 return new;
end $$;
revoke all on function public.withdraw_handout() from public,anon,authenticated;
grant execute on function public.withdraw_handout() to service_role;
drop trigger if exists withdraw_handout on public.screamsheets;
create trigger withdraw_handout after update of embargo,trashed_at on public.screamsheets
 for each row when (new.template<>'session-index' and new.owner_key is not null and old.embargo is null
   and (new.embargo is not null or new.trashed_at is not null)) execute function public.withdraw_handout();

create or replace function public.studio_command(p_owner text,p_cmd jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
 kind text:=p_cmd->>'action'; doc text:=p_cmd->>'id'; step text:=p_cmd->>'slot';
 ts bigint:=floor(extract(epoch from clock_timestamp())*1000);
 rev int; val jsonb; state bigint; item public.screamsheets%rowtype; board public.screamsheets%rowtype;
 listed boolean;
begin
 if nullif(trim(p_owner),'') is null then raise exception 'forbidden' using errcode='42501'; end if;
 case kind
 when 'open' then
   select payload,version into val,rev from public.studio_entries where owner_key=p_owner and slot='desk';
   return jsonb_build_object('desk',coalesce(val,'{"profiles":[],"tags":{},"active":"","order":[],"board":""}'::jsonb),
    'version',coalesce(rev,0),
    'resources',coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'label',label,'version',version) order by label)
      from public.studio_entries where owner_key=p_owner and slot!='desk'),'[]'),
    'stages',coalesce((select jsonb_object_agg(id,embargo) from public.screamsheets
      where owner_key=p_owner and trashed_at is null and embargo is not null),'{}'),
    'trash',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'stamp',trashed_at) order by trashed_at desc)
      from public.screamsheets where owner_key=p_owner and trashed_at is not null),'[]'),
    'recent',coalesce((select jsonb_agg(to_jsonb(r) order by modified desc,id desc) from (
      select id,title,template,coalesce(artifact_type,'sheet') as type,created_at as "createdAt",coalesce(updated_at,created_at) as modified,
        left(coalesce(branding->>'outlet',settings->>'headerTitle',settings->>'subject',''),72) as heading,
        case when blocks->0->>'visibility' is null then
          left(coalesce(blocks->0->>'text',blocks->0->>'body',''),160) else '' end as excerpt
      from public.screamsheets where owner_key=p_owner and trashed_at is null and template!='session-index'
      order by modified desc,id desc limit 6) r),'[]'));
 when 'desk','resource' then
   if kind='desk' then step:='desk';rev:=(p_cmd->>'version')::integer;else rev:=0;end if;
   if rev=0 then
     insert into public.studio_entries values(p_owner,step,coalesce(p_cmd->>'label',''),1,p_cmd->'payload')
       on conflict do nothing;
   else
     update public.studio_entries set version=version+1,payload=p_cmd->'payload'
       where owner_key=p_owner and slot=step and version=rev;
   end if;
   if not found then raise exception 'stale' using errcode='40001'; end if;
   return jsonb_build_object('version',rev+1);
 when 'read' then
   select payload into strict val from public.studio_entries where owner_key=p_owner and slot=step;
   return jsonb_build_object('payload',val);
 when 'remove' then
   delete from public.studio_entries where owner_key=p_owner and slot=step;
 when 'history' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label,'stamp',stamp) order by stamp desc,id desc)
     from public.studio_revisions where owner_key=p_owner and sheet_id=doc),'[]');
 when 'snapshot' then
   select snapshot into strict val from public.studio_revisions where owner_key=p_owner and id=doc;
   return val;
 when 'checkpoint' then
   insert into public.studio_revisions(owner_key,sheet_id,stamp,label,snapshot)
     select p_owner,doc,ts,p_cmd->>'label',to_jsonb(s)-'owner_key'-'embargo'-'trashed_at' from public.screamsheets s
     where s.owner_key=p_owner and s.id=doc and s.trashed_at is null;
   if not found then raise no_data_found; end if;
 when 'recover' then
   update public.screamsheets set trashed_at=null,embargo=0,updated_at=ts
     where owner_key=p_owner and id=doc and trashed_at is not null;
   if not found then raise no_data_found; end if;
 when 'purge' then
   delete from public.screamsheets where owner_key=p_owner and id=doc and trashed_at is not null;
   if not found then raise no_data_found; end if;
   delete from public.studio_revisions where owner_key=p_owner and sheet_id=doc;
 when 'stage' then
   state:=case p_cmd->>'mode' when 'queue' then ts when 'public' then null else 0 end;
   update public.screamsheets set embargo=state where owner_key=p_owner and id=doc and trashed_at is null and (template!='session-index' or p_cmd->>'mode'='public');
   if not found then raise no_data_found; end if;
   return jsonb_build_object('embargo',state);
 when 'release','cue' then
   -- Lock the archive and handout in one transaction. A failed archive write
   -- cannot make an unlisted handout public or lose a concurrent reveal.
   select * into strict board from public.screamsheets where id=p_cmd->>'board'
      and owner_key=p_owner and template='session-index' and trashed_at is null and embargo is null for update;
   select exists(select from jsonb_array_elements(board.blocks) b where b->>'type'='brief' and b->>'text'=doc and b->>'visibility' is null) into listed;
   if doc is not null then
     select * into strict item from public.screamsheets where id=doc and owner_key=p_owner
       and template!='session-index' and trashed_at is null for update;
   end if;
   if kind='release' then
     if doc is null then raise no_data_found; end if;
     update public.screamsheets set embargo=null where owner_key=p_owner and id=doc;
     if not listed then
       select b into val from jsonb_array_elements(board.blocks) b where b->>'type'='brief' and b->>'text'=doc limit 1;
       if val is not null then
         board.blocks:=(select coalesce(jsonb_agg(b order by n),'[]'::jsonb) from jsonb_array_elements(board.blocks) with ordinality t(b,n) where b<>val);
       end if;
       board.blocks:=board.blocks || jsonb_build_array(jsonb_build_object('type','brief','id',doc,
         'text',doc,'heading',coalesce(nullif(p_cmd->>'heading',''),val->>'heading','Handout '||(jsonb_array_length(board.blocks)+1)::text),'releasedAt',ts,
         'format',coalesce(item.artifact_type,'sheet'),'group',coalesce(p_cmd->>'group','')));
     end if;
   elsif doc is not null and (not listed or item.embargo is not null) then raise no_data_found; end if;
   update public.screamsheets set blocks=board.blocks,settings=board.settings||jsonb_build_object('onStage',doc),updated_at=greatest(ts,coalesce(board.updated_at,board.created_at)+1)
     where id=board.id and owner_key=p_owner;
 else raise exception 'invalid action';
 end case;
 return '{"ok":true}';
end $$;
revoke all on function public.studio_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.studio_command(text,jsonb) to service_role;
commit;
