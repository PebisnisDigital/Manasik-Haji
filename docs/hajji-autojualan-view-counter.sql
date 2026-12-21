-- Views are sourced only from published AUTOJUALAN plans, not account insights.
create table if not exists hajji_ticket_private.autojualan_view_checks (
 schedule_id text primary key,
 post_id text,
 views bigint check (views >= 0),
 measured_at timestamptz,
 retry_at timestamptz not null default now()
);
create table if not exists hajji_ticket_private.autojualan_view_lease (
 id boolean primary key default true check (id), token_hash text, expires_at timestamptz, opened boolean not null default false
);
alter table hajji_ticket_private.autojualan_view_checks enable row level security;
alter table hajji_ticket_private.autojualan_view_lease enable row level security;
revoke all on hajji_ticket_private.autojualan_view_checks, hajji_ticket_private.autojualan_view_lease from public,anon,authenticated;
insert into hajji_ticket_private.autojualan_view_lease(id) values(true) on conflict do nothing;

create or replace function public.hajji_autojualan_public_views() returns jsonb language sql stable security definer set search_path='' as $$
 with measured as (
  select distinct on (post_id) post_id,views,measured_at from hajji_ticket_private.autojualan_view_checks
  where post_id is not null and views is not null order by post_id,measured_at desc
 )
 select jsonb_build_object('views',sum(views),'measuredAt',max(measured_at),'measuredPosts',count(*))
 from measured
$$;
revoke all on function public.hajji_autojualan_public_views() from public;
grant execute on function public.hajji_autojualan_public_views() to anon,authenticated;

create or replace function hajji_ticket_private.autojualan_view_wake() returns void language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 update hajji_ticket_private.autojualan_view_lease set token_hash=hajji_ticket_private.hash(t),expires_at=now()+interval '3 minutes',opened=false
 where id and (expires_at is null or expires_at<now());
 if not found then return;end if;
 perform net.http_post(url:='https://autojualan.biz.id/api/autojualan-views',
  body:=jsonb_build_object('ticket',t),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=55000);
end $$;
revoke all on function hajji_ticket_private.autojualan_view_wake() from public,anon,authenticated;

create or replace function public.hajji_autojualan_view_work(k text,t text,op text,data jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare row_data jsonb; sid text; pid text; seen bigint; due interval; stamp timestamptz;
begin
 if k is null or length(k)<>64 or not exists(select 1 from hajji_ticket_private.settings where id and gateway_hash<>'' and gateway_hash=hajji_ticket_private.hash(k))
 or t is null or t!~'^[a-f0-9]{64}$' then raise exception 'Forbidden' using errcode='42501';end if;
 if op='claim' then
  update hajji_ticket_private.autojualan_view_lease set opened=true
   where id and not opened and expires_at>now() and token_hash=hajji_ticket_private.hash(t);
  if not found then raise exception 'Forbidden' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(p) - 'retry_at' - 'schedule_at'),'[]'::jsonb) from (
   select a.repliz_id as schedule_id,min(a.account_snapshot) as account_id,v.post_id,v.retry_at,min(a.schedule_at) as schedule_at
   from hajji_ticket_private.autojualan_plan a
   left join hajji_ticket_private.autojualan_view_checks v on v.schedule_id=a.repliz_id
   where a.platform='threads' and a.delivery_state='published' and a.schedule_at<=now()
    and a.repliz_id ~ '^[a-f0-9]{24}$' and a.account_snapshot ~ '^[a-f0-9]{24}$' and (v.retry_at is null or v.retry_at<=now())
   group by a.repliz_id,v.post_id,v.retry_at
   order by v.retry_at nulls first,min(a.schedule_at),a.repliz_id limit 18
  ) p);
 end if;
 if op<>'save' or not exists(select 1 from hajji_ticket_private.autojualan_view_lease where id and opened and expires_at>now() and token_hash=hajji_ticket_private.hash(t) for update)
  or jsonb_typeof(data) is distinct from 'array' or jsonb_array_length(data)>18 then raise exception 'Forbidden' using errcode='42501'; end if;
 for row_data in select value from jsonb_array_elements(data) loop
  sid:=row_data->>'scheduleId'; pid:=row_data->>'postId'; seen:=null; stamp:=null;
  select min(schedule_at) into stamp from hajji_ticket_private.autojualan_plan where platform='threads' and delivery_state='published' and repliz_id=sid;
  if stamp is null or sid !~ '^[a-f0-9]{24}$' then continue; end if;
  if pid ~ '^[0-9]{10,30}$' and row_data->>'views' ~ '^[0-9]{1,15}$' then seen:=(row_data->>'views')::bigint; end if;
  if pid is not null and pid !~ '^[0-9]{10,30}$' then pid:=null; end if;
  due:=case when row_data->>'limited'='true' then interval '1 hour' when seen is null then interval '2 days' when stamp>now()-interval '5 days' then interval '1 day' else interval '7 days' end;
  insert into hajji_ticket_private.autojualan_view_checks as existing(schedule_id,post_id,views,measured_at,retry_at)
   values(sid,pid,seen,case when seen is not null then now() else null end,now()+due)
  on conflict(schedule_id) do update set
   post_id=coalesce(excluded.post_id,existing.post_id),
   views=coalesce(excluded.views,existing.views),
   measured_at=coalesce(excluded.measured_at,existing.measured_at),
   retry_at=excluded.retry_at;
 end loop;
 update hajji_ticket_private.autojualan_view_lease set token_hash=null,opened=false,expires_at=null where id;
 return '{"ok":true}'::jsonb;
end $$;
revoke all on function public.hajji_autojualan_view_work(text,text,text,jsonb) from public;
grant execute on function public.hajji_autojualan_view_work(text,text,text,jsonb) to anon;
