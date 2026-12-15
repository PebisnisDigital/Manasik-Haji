-- Lead Factory: use the existing authenticated worker lease; OFF until deployed.
alter table hajji_ticket_private.autojualan_settings add column if not exists lead_migration_enabled boolean not null default false;
alter table hajji_ticket_private.lead_factory_migration add column if not exists claim_nonce text, add column if not exists retry_at timestamptz not null default now(), add column if not exists attempts integer not null default 0;
create index if not exists lead_factory_ready_idx on hajji_ticket_private.lead_factory_migration(schedule_at,retry_at) where state='ready';

create or replace function hajji_ticket_private.lead_factory_eligible(m hajji_ticket_private.lead_factory_migration)
returns boolean language sql stable set search_path='' as $$
 select exists(
  select 1 from hajji_ticket_private.autojualan_plan p
  join hajji_ticket_private.autojualan_campaigns c on c.id=p.campaign_id
  join hajji_ticket_private.affiliate_members a on a.registration_id=p.registration_id
  where p.id=m.plan_id and c.auto_registration_id is not null and c.dispatch_state='approved'
   and p.delivery_state='scheduled' and p.bridge_nonce is null and p.media_url is null
   and p.body=m.old_body and p.content_title=m.old_title and p.repliz_id=m.provider_id
   and p.account_snapshot=m.account_id and p.platform=m.platform and p.schedule_at=m.schedule_at
   and m.schedule_at>now()+interval '30 minutes'
   and (p.platform='threads' and p.target_id='feed' or p.platform='whatsapp' and p.target_id='status')
   and a.active and a.approved_at is not null and a.code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.code not like 'HJ-%'
   and p.link_snapshot='https://hajji.digital/'||lower(a.code)
   and position('{{' in m.new_body)=0 and length(trim(m.new_body))>0 and (m.platform<>'threads' or length(m.new_body)<=500)
   and hajji_ticket_private.autojualan_allowed(p.registration_id) and hajji_ticket_private.autojualan_live(p)
 )
$$;
revoke all on function hajji_ticket_private.lead_factory_eligible(hajji_ticket_private.lead_factory_migration) from public,anon,authenticated;

create or replace function hajji_ticket_private.lead_factory_worker_op(op text,data jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare m hajji_ticket_private.lead_factory_migration; p hajji_ticket_private.autojualan_plan; n text:=data->>'nonce'; action_state text:=data->>'state';
begin
 if n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Invalid migration nonce';end if;
 if op='lead-next' then
  if not exists(select 1 from hajji_ticket_private.autojualan_settings where id and lead_migration_enabled) then return jsonb_build_object('empty',true);end if;
  -- No mutation of expired/blocked jobs: retain them for review.
  select q.* into m from hajji_ticket_private.lead_factory_migration q where q.state='ready' and q.retry_at<=now() and q.attempts<5 and hajji_ticket_private.lead_factory_eligible(q) order by q.schedule_at,q.plan_id limit 1 for update of q skip locked;
  if not found then return jsonb_build_object('empty',true);end if;
  update hajji_ticket_private.lead_factory_migration set claim_nonce=n,retry_at=now()+interval '2 minutes',attempts=attempts+1,updated_at=now() where plan_id=m.plan_id;
  return jsonb_build_object('id',m.plan_id,'account_id',m.account_id,'schedule_id',m.provider_id,'schedule_at',m.schedule_at,'platform',m.platform,'old_body',m.old_body,'new_body',m.new_body);
 end if;
 select * into m from hajji_ticket_private.lead_factory_migration where plan_id=(data->>'id')::uuid for update;
 if not found or m.state<>'ready' or m.claim_nonce is distinct from n then raise exception 'Invalid migration claim';end if;
 if op='lead-verify' then return jsonb_build_object('ok',exists(select 1 from hajji_ticket_private.autojualan_settings where id and lead_migration_enabled) and hajji_ticket_private.lead_factory_eligible(m));end if;
 if op<>'lead-finish' or action_state not in ('verified','review','retry') or action_state is null then raise exception 'Invalid migration result';end if;
 if action_state='verified' then
  select * into p from hajji_ticket_private.autojualan_plan where id=m.plan_id for update;
  if p.delivery_state='scheduled' and p.body=m.old_body and p.content_title=m.old_title and p.repliz_id=m.provider_id and p.account_snapshot=m.account_id and p.schedule_at=m.schedule_at and p.bridge_nonce is null then
   update hajji_ticket_private.autojualan_plan set body=m.new_body,content_title=m.new_title,delivery_note='Lead Factory V2: jadwal Repliz diperbarui dan diverifikasi.',delivery_updated_at=now() where id=m.plan_id;
  else action_state:='review';end if;
 end if;
 update hajji_ticket_private.lead_factory_migration set state=case when action_state='retry' then case when attempts>=5 then 'review' else 'ready' end else action_state end,claim_nonce=null,retry_at=now()+interval '2 minutes',note=left(coalesce(data->>'note',''),300),updated_at=now() where plan_id=m.plan_id;
 return jsonb_build_object('ok',true,'state',action_state);
end $$;
revoke all on function hajji_ticket_private.lead_factory_worker_op(text,jsonb) from public,anon,authenticated;

-- Insert routing only after existing gateway and lease authentication.
do $patch$
declare d text; old text:=$x$ if op='release' then$x$;
begin
 d:=pg_get_functiondef('public.hajji_autojualan_worker(text,text,jsonb)'::regprocedure);
 if position('lead_factory_worker_op' in d)=0 then
  if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'Worker source changed';end if;
  execute replace(d,old,$x$ if op in ('lead-next','lead-verify','lead-finish') then return hajji_ticket_private.lead_factory_worker_op(op,data);end if;
 if op='release' then$x$);
 end if;
 d:=pg_get_functiondef('hajji_ticket_private.autojualan_wake()'::regprocedure);
 old:=$x$ then return;end if;
 update hajji_ticket_private.autojualan_worker_lease$x$;
 if position('lead_migration_enabled' in d)=0 then
  if (length(d)-length(replace(d,old,'')))/length(old)<>1 then raise exception 'Wake source changed';end if;
  execute replace(d,old,$x$ and not (exists(select 1 from hajji_ticket_private.autojualan_settings where id and lead_migration_enabled) and exists(select 1 from hajji_ticket_private.lead_factory_migration m where m.state='ready' and m.attempts<5 and m.retry_at<=now() and hajji_ticket_private.lead_factory_eligible(m))) then return;end if;
 update hajji_ticket_private.autojualan_worker_lease$x$);
 end if;
end $patch$;
