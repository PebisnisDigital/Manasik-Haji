-- AUTOJUALAN device push. Private data, explicit per-device consent, no backfill.
create table hajji_ticket_private.push_devices(
 id uuid primary key default gen_random_uuid(), registration_id text not null references hajji_ticket_private.registrations(id) on delete cascade,
 endpoint text not null unique check(length(endpoint) between 20 and 2048), p256dh text not null, auth_key text not null,
 active boolean not null default true, consent_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index push_devices_owner on hajji_ticket_private.push_devices(registration_id) where active;
create table hajji_ticket_private.push_jobs(
 id uuid primary key default gen_random_uuid(), event_key text unique, kind text not null check(kind in ('manual','lead','commission')),
 title text not null check(length(title) between 1 and 80), body text not null check(length(body) between 1 and 180),
 destination text not null check(destination in ('home','jaringan','komisi','kelas','ebook','profile')),
 audience text not null check(audience in ('all','free','paid','member')), target_id text,
 schedule_at timestamptz not null default now(), created_at timestamptz not null default now(), created_by uuid,
 expanded_at timestamptz, cancelled_at timestamptz
);
create index push_jobs_due on hajji_ticket_private.push_jobs(schedule_at) where expanded_at is null and cancelled_at is null;
create table hajji_ticket_private.push_deliveries(
 id uuid primary key default gen_random_uuid(), job_id uuid not null references hajji_ticket_private.push_jobs(id) on delete cascade,
 device_id uuid not null references hajji_ticket_private.push_devices(id) on delete cascade, registration_id text not null,
 state text not null default 'pending' check(state in ('pending','sending','accepted','failed','skipped')),
 updated_at timestamptz not null default now(), attempt_nonce text, unique(job_id,device_id)
);
create index push_deliveries_pending on hajji_ticket_private.push_deliveries(updated_at) where state in ('pending','sending');
create table hajji_ticket_private.push_worker_lease(id boolean primary key default true check(id),token_hash text,expires_at timestamptz);
insert into hajji_ticket_private.push_worker_lease(id) values(true);
create table hajji_ticket_private.push_config(id boolean primary key default true check(id),automatic boolean not null default true);
insert into hajji_ticket_private.push_config(id) values(true);
alter table hajji_ticket_private.push_devices enable row level security;
alter table hajji_ticket_private.push_jobs enable row level security;
alter table hajji_ticket_private.push_deliveries enable row level security;
alter table hajji_ticket_private.push_worker_lease enable row level security;
alter table hajji_ticket_private.push_config enable row level security;
revoke all on hajji_ticket_private.push_devices,hajji_ticket_private.push_jobs,hajji_ticket_private.push_deliveries,hajji_ticket_private.push_worker_lease,hajji_ticket_private.push_config from public,anon,authenticated;

create function hajji_ticket_private.push_tier(rid text) returns text language sql stable set search_path='' as $$
 select case when not coalesce(r.access_suspended,false) and r.program in ('hajj','umrah') and r.status='approved' then 'paid'
 when not coalesce(r.access_suspended,false) and hajji_ticket_private.contest_free_access(r.id) then 'free' else null end
 from hajji_ticket_private.registrations r where r.id=rid
$$;
create function hajji_ticket_private.push_member(k text,secret text,ip text,op text,data jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare s jsonb; r jsonb; rid text; ep text:=data->>'endpoint'; p text:=data->>'p256dh'; a text:=data->>'auth'; existing uuid;
begin
 if coalesce(secret,'') !~ '^[a-f0-9]{64}$' or jsonb_typeof(data) is distinct from 'object' or length(data::text)>4096 then return '{"status":"denied"}';end if;
 s:=hajji_ticket_private.gateway(k,'get',secret,ip,'{}');r:=s->'registration';rid:=r->>'id';
 if coalesce(rid,'') !~ '^HJ-[A-F0-9]{12}$' or r->'access_suspended' is distinct from 'false'::jsonb
  or (s->>'memberAreaAccess' not in ('paid','affiliate_only')) is not false
  or hajji_ticket_private.push_tier(rid) is null then return '{"status":"denied"}';end if;
 if op not in ('status','enable','disable') or ep is null or length(ep)>2048 or ep !~ '^https://[A-Za-z0-9.-]+/[^[:space:]]+$' then return '{"status":"invalid"}';end if;
 if op='status' then return jsonb_build_object('status','ok','active',exists(select 1 from hajji_ticket_private.push_devices d where d.registration_id=rid and d.endpoint=ep and d.active));end if;
 if op='disable' then
  update hajji_ticket_private.push_devices set active=false,updated_at=now() where registration_id=rid and endpoint=ep;
  return '{"status":"ok","active":false}';
 end if;
 if data->'consent' is distinct from 'true'::jsonb or coalesce(p,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(a,'') !~ '^[A-Za-z0-9_-]{22}$' then return '{"status":"invalid"}';end if;
 if (select count(*) from hajji_ticket_private.push_devices where registration_id=rid and active and endpoint<>ep)>=20 then return '{"status":"limit"}';end if;
 insert into hajji_ticket_private.push_devices(registration_id,endpoint,p256dh,auth_key)
 values(rid,ep,p,a) on conflict(endpoint) do update set registration_id=excluded.registration_id,p256dh=excluded.p256dh,auth_key=excluded.auth_key,active=true,consent_at=now(),updated_at=now();
 return '{"status":"ok","active":true}';
end $$;

create function hajji_ticket_private.push_admin(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); sid uuid; job_uuid uuid; audience_value text:=data->>'audience'; target_value text:=data->>'target_id'; at_time timestamptz; message_title text:=btrim(data->>'title'); message_body text:=btrim(data->>'body'); dest text:=data->>'destination'; result jsonb;
begin
 if uid is null or not exists(select 1 from auth.users u join auth.sessions ses on ses.user_id=u.id and ses.id::text=auth.jwt()->>'session_id' where u.id=uid and u.raw_app_meta_data->'manasik_superadmin'='true'::jsonb and u.deleted_at is null and (u.banned_until is null or u.banned_until<now()) and (ses.not_after is null or ses.not_after>now())) then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 if jsonb_typeof(data) is distinct from 'object' or length(data::text)>4096 then raise exception 'Data tidak valid.';end if;
 if op='list' then
  return jsonb_build_object('automatic',(select automatic from hajji_ticket_private.push_config where id),
   'devices',(select count(*) from hajji_ticket_private.push_devices d where d.active and hajji_ticket_private.push_tier(d.registration_id) is not null),
   'members',(select count(distinct registration_id) from hajji_ticket_private.push_devices d where d.active and hajji_ticket_private.push_tier(d.registration_id) is not null),
   'free',(select count(distinct registration_id) from hajji_ticket_private.push_devices d where d.active and hajji_ticket_private.push_tier(d.registration_id)='free'),
   'paid',(select count(distinct registration_id) from hajji_ticket_private.push_devices d where d.active and hajji_ticket_private.push_tier(d.registration_id)='paid'),
   'jobs',coalesce((select jsonb_agg(to_jsonb(z) order by z.created_at desc) from (
    select j.id,j.kind,j.title,j.audience,j.schedule_at,j.created_at,j.expanded_at,j.cancelled_at,
     count(d.id) filter(where d.state='accepted') accepted,count(d.id) filter(where d.state='failed') failed,count(d.id) filter(where d.state in ('pending','sending')) pending,count(d.id) filter(where d.state='skipped') skipped
     from (select * from hajji_ticket_private.push_jobs order by created_at desc limit 30) j left join hajji_ticket_private.push_deliveries d on d.job_id=j.id group by j.id,j.kind,j.title,j.audience,j.schedule_at,j.created_at,j.expanded_at,j.cancelled_at
   ) z),'[]'::jsonb));
 elsif op='members' then
  return jsonb_build_object('members',coalesce((select jsonb_agg(to_jsonb(z)) from (
    select r.id,left(r.name,60) name,count(*) devices from hajji_ticket_private.registrations r join hajji_ticket_private.push_devices d on d.registration_id=r.id and d.active
    where hajji_ticket_private.push_tier(r.id) is not null and (r.name ilike '%'||left(coalesce(data->>'search',''),60)||'%' or r.id=upper(coalesce(data->>'search','')))
    group by r.id,r.name order by r.name limit 100) z),'[]'::jsonb));
 elsif op='automatic' and jsonb_typeof(data->'enabled')='boolean' then
  update hajji_ticket_private.push_config set automatic=(data->>'enabled')::boolean where id;
  return '{"ok":true}';
 elsif op='cancel' and coalesce(data->>'id','')~*'^[0-9a-f-]{36}$' then
  update hajji_ticket_private.push_jobs set cancelled_at=now() where id=(data->>'id')::uuid and expanded_at is null and cancelled_at is null and kind='manual';
  return jsonb_build_object('ok',found);
 elsif op='create' and data->'confirmed'='true'::jsonb then
  if coalesce(data->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
   or coalesce(length(message_title),0) not between 1 and 80 or coalesce(length(message_body),0) not between 1 and 180
   or (message_title||message_body)~'[[:cntrl:]]' or coalesce(dest,'') not in ('home','jaringan','komisi','kelas','ebook','profile')
   or coalesce(audience_value,'') not in ('all','free','paid','member') or (audience_value='member' and (coalesce(target_value,'') !~ '^HJ-[A-F0-9]{12}$' or hajji_ticket_private.push_tier(target_value) is null)) then raise exception 'Periksa isi, tujuan, dan penerima notifikasi.';end if;
  job_uuid:=(data->>'id')::uuid;at_time:=coalesce(nullif(data->>'schedule_at','')::timestamptz,now());
  if at_time<now()-interval '2 minutes' or at_time>now()+interval '365 days' then raise exception 'Waktu penjadwalan tidak valid.';end if;
  if (select count(*) from hajji_ticket_private.push_jobs where kind='manual' and created_at>now()-interval '1 hour')>=20 then raise exception 'Batas pengiriman manual tercapai. Coba lagi nanti.';end if;
  insert into hajji_ticket_private.push_jobs(id,kind,title,body,destination,audience,target_id,schedule_at,created_by)
  values(job_uuid,'manual',message_title,message_body,dest,audience_value,case when audience_value='member' then target_value end,at_time,uid)
  on conflict(id) do nothing;
  return jsonb_build_object('ok',true,'id',job_uuid);
 end if;
 raise exception 'Tindakan tidak tersedia.';
end $$;

create function hajji_ticket_private.push_auto_event(owner text,event_id text,event_kind text) returns void language plpgsql set search_path='' as $$
begin
 if owner is null or hajji_ticket_private.push_tier(owner) is null or not exists(select 1 from hajji_ticket_private.push_config where id and automatic) or not exists(select 1 from hajji_ticket_private.push_devices where registration_id=owner and active) then return;end if;
 insert into hajji_ticket_private.push_jobs(event_key,kind,title,body,destination,audience,target_id)
 values(event_kind||':'||event_id||':'||owner,event_kind,case when event_kind='lead' then 'Ada pendaftar baru!' else 'Komisi baru masuk!' end,
 case when event_kind='lead' then 'Cek pendaftar dari link affiliate kamu di Jaringan.' else 'Buka Member Area untuk melihat komisi terbaru.' end,
 case when event_kind='lead' then 'jaringan' else 'komisi' end,'member',owner) on conflict(event_key) do nothing;
end $$;
create function hajji_ticket_private.push_registration_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.program in ('hajj','umrah') and new.referrer_id is not null and new.referrer_id<>new.id then
  if tg_op='INSERT' or (tg_op='UPDATE' and (old.referrer_id is distinct from new.referrer_id or old.program is distinct from new.program)) then perform hajji_ticket_private.push_auto_event(new.referrer_id,new.id,'lead');end if;
  if new.status='approved' and new.referral_commission>0 and (tg_op='INSERT' or (tg_op='UPDATE' and old.status is distinct from 'approved')) then perform hajji_ticket_private.push_auto_event(new.referrer_id,new.id,'commission');end if;
 end if;
 if new.program in ('hajj','umrah') and new.status='approved' and new.amount>=1000 and (tg_op='INSERT' or (tg_op='UPDATE' and old.status is distinct from 'approved')) and exists(
  select 1 from hajji_ticket_private.contest_purchases p where p.registration_id=new.id and p.upgrade_commission_policy and p.self_base_amount=new.amount and p.self_commission>0)
 then perform hajji_ticket_private.push_auto_event(new.id,'self-'||new.id,'commission');end if;
 return new;
exception when others then raise warning 'Push event queue unavailable';return new;
end $$;
create trigger push_registration_event after insert or update of status,referrer_id,program on hajji_ticket_private.registrations for each row execute function hajji_ticket_private.push_registration_trigger();

create function hajji_ticket_private.push_contest_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.inviter_id is distinct from new.registration_id then perform hajji_ticket_private.push_auto_event(new.inviter_id,'contest-'||new.registration_id,'lead');end if;
 return new;
exception when others then raise warning 'Push event queue unavailable';return new;
end $$;
create trigger push_contest_event after insert on hajji_ticket_private.contest_invitation_attributions for each row execute function hajji_ticket_private.push_contest_trigger();
revoke all on function hajji_ticket_private.push_contest_trigger() from public,anon,authenticated;

create function hajji_ticket_private.push_worker_run(ticket text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare job_row record; rows jsonb; ret int; d_id uuid; wanted_state text;
begin
 if op='claim' then
  -- A crashed or ambiguous delivery is not blindly retried.
  update hajji_ticket_private.push_deliveries set state='failed',updated_at=now() where state='sending' and updated_at<now()-interval '2 minutes';
  for job_row in select * from hajji_ticket_private.push_jobs x where x.schedule_at<=now() and x.expanded_at is null and x.cancelled_at is null order by x.schedule_at limit 20 for update skip locked loop
   insert into hajji_ticket_private.push_deliveries(job_id,device_id,registration_id)
   select job_row.id,d.id,d.registration_id from hajji_ticket_private.push_devices d
   cross join lateral (select hajji_ticket_private.push_tier(d.registration_id) as tier) t
   where d.active and d.consent_at<=case when job_row.kind='manual' then now() else job_row.created_at end and t.tier is not null
   and (job_row.kind='manual' or exists(select 1 from hajji_ticket_private.push_config where id and automatic))
   and (job_row.audience='all' or job_row.audience=t.tier or (job_row.audience='member' and d.registration_id=job_row.target_id))
   on conflict(job_id,device_id) do nothing;
   update hajji_ticket_private.push_jobs set expanded_at=now() where id=job_row.id;
  end loop;
  update hajji_ticket_private.push_deliveries x set state='skipped',updated_at=now() where x.state='pending' and not exists(
   select 1 from hajji_ticket_private.push_devices d join hajji_ticket_private.push_jobs j on j.id=x.job_id
   where d.id=x.device_id and d.active and d.registration_id=x.registration_id and hajji_ticket_private.push_tier(d.registration_id) is not null
   and (j.kind='manual' or exists(select 1 from hajji_ticket_private.push_config where id and automatic))
   and (j.audience='all' or j.audience=hajji_ticket_private.push_tier(d.registration_id) or (j.audience='member' and j.target_id=d.registration_id)));
  with selected as (select x.id from hajji_ticket_private.push_deliveries x where x.state='pending' order by x.updated_at limit 20 for update skip locked),
   claimed as (update hajji_ticket_private.push_deliveries x set state='sending',updated_at=now(),attempt_nonce=hajji_ticket_private.hash(ticket) from selected s where x.id=s.id returning x.*)
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'job_id',j.id,'title',j.title,'body',j.body,'destination',j.destination,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth_key)),'[]') into rows
  from claimed x join hajji_ticket_private.push_jobs j on j.id=x.job_id join hajji_ticket_private.push_devices d on d.id=x.device_id;
  return jsonb_build_object('deliveries',rows);
 elsif op='finish' then
  if coalesce(data->>'id','') !~* '^[0-9a-f-]{36}$' or coalesce(data->>'state','') not in ('accepted','failed','skipped','expired') then raise exception 'Status tidak valid.';end if;
  d_id:=(data->>'id')::uuid;wanted_state:=data->>'state';
  if wanted_state='expired' then update hajji_ticket_private.push_devices d set active=false,updated_at=now() from hajji_ticket_private.push_deliveries x where x.id=d_id and x.device_id=d.id and x.registration_id=d.registration_id and x.attempt_nonce=hajji_ticket_private.hash(ticket) and x.state='sending' and d.updated_at<=x.updated_at;end if;
  update hajji_ticket_private.push_deliveries set state=case when wanted_state='expired' then 'failed' else wanted_state end,updated_at=now() where id=d_id and attempt_nonce=hajji_ticket_private.hash(ticket) and state='sending';
  return jsonb_build_object('ok',found);
 end if;
 raise exception 'Operasi tidak tersedia.';
end $$;

create function hajji_ticket_private.push_worker(k text,ticket text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if length(coalesce(k,''))<>64 or not exists(select 1 from hajji_ticket_private.settings s where s.id and s.gateway_hash=hajji_ticket_private.hash(k))
 or coalesce(ticket,'') !~ '^[a-f0-9]{64}$' or not exists(select 1 from hajji_ticket_private.push_worker_lease l where l.id and l.expires_at>now() and l.token_hash=hajji_ticket_private.hash(ticket)) then raise exception 'Akses ditolak.' using errcode='42501';end if;
 return hajji_ticket_private.push_worker_run(ticket,op,data);
end $$;
revoke all on function hajji_ticket_private.push_worker_run(text,text,jsonb) from public,anon,authenticated;

create function hajji_ticket_private.push_wake() returns void language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 if not exists(select 1 from hajji_ticket_private.push_jobs where expanded_at is null and cancelled_at is null and schedule_at<=now()) and not exists(select 1 from hajji_ticket_private.push_deliveries where state='pending' or (state='sending' and updated_at<now()-interval '2 minutes')) then return;end if;
 update hajji_ticket_private.push_worker_lease set token_hash=hajji_ticket_private.hash(t),expires_at=now()+interval '65 seconds' where id and (expires_at is null or expires_at<now());
 if found then perform net.http_post(url:='https://autojualan.biz.id/api/push?action=worker',body:=jsonb_build_object('ticket',t),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=45000);end if;
end $$;

create function public.autojualan_push_member(k text,secret text,ip text,op text,data jsonb) returns jsonb language sql set search_path='' as $$select hajji_ticket_private.push_member(k,secret,ip,op,data)$$;
create function public.autojualan_push_admin(op text,data jsonb) returns jsonb language sql set search_path='' as $$select hajji_ticket_private.push_admin(op,data)$$;
create function public.autojualan_push_worker(k text,ticket text,op text,data jsonb) returns jsonb language sql set search_path='' as $$select hajji_ticket_private.push_worker(k,ticket,op,data)$$;
revoke all on function hajji_ticket_private.push_tier(text),hajji_ticket_private.push_auto_event(text,text,text),hajji_ticket_private.push_registration_trigger(),hajji_ticket_private.push_wake() from public,anon,authenticated;
revoke all on function hajji_ticket_private.push_member(text,text,text,text,jsonb),public.autojualan_push_member(text,text,text,text,jsonb),hajji_ticket_private.push_worker(text,text,text,jsonb),public.autojualan_push_worker(text,text,text,jsonb),hajji_ticket_private.push_admin(text,jsonb),public.autojualan_push_admin(text,jsonb) from public,anon,authenticated;
grant execute on function hajji_ticket_private.push_member(text,text,text,text,jsonb),public.autojualan_push_member(text,text,text,text,jsonb),hajji_ticket_private.push_worker(text,text,text,jsonb),public.autojualan_push_worker(text,text,text,jsonb) to anon;
grant execute on function hajji_ticket_private.push_admin(text,jsonb),public.autojualan_push_admin(text,jsonb) to authenticated;
