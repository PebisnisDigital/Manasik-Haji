
-- Apply once the existing autojualan-device-push.sql migration is present.
-- Public devices and delivery records are separate from authenticated member push.
-- Idempotent: never backfill visitor installation or consent; member tables unchanged.
begin;
set local lock_timeout='3s';

create table if not exists hajji_ticket_private.push_visitor_rate(
 bucket text primary key check(length(bucket)=64), started timestamptz not null default now(), hits integer not null default 1
);
create index if not exists push_visitor_rate_started on hajji_ticket_private.push_visitor_rate(started);
alter table hajji_ticket_private.push_visitor_rate enable row level security;
revoke all on hajji_ticket_private.push_visitor_rate from public,anon,authenticated;
create table if not exists hajji_ticket_private.push_installations(
 id uuid primary key default gen_random_uuid(),
 token_hash text not null unique check(length(token_hash)=64),
 public_stage text not null check(public_stage in ('lp','contest')),
 registration_id text references hajji_ticket_private.registrations(id) on delete cascade,
 member_device_id uuid unique references hajji_ticket_private.push_devices(id) on delete set null,
 first_seen timestamptz not null default now(),
 last_seen timestamptz not null default now()
);
alter table hajji_ticket_private.push_installations add column if not exists standalone_seen boolean not null default true;
-- Every existing row was registered only by the old installed flow. Future browser-only rows are false.
alter table hajji_ticket_private.push_installations alter column standalone_seen set default false;
create index if not exists push_installations_seen on hajji_ticket_private.push_installations(last_seen);
create index if not exists push_installations_owner on hajji_ticket_private.push_installations(registration_id);
create table if not exists hajji_ticket_private.push_visitor_devices(
 id uuid primary key default gen_random_uuid(),
 installation_id uuid not null unique references hajji_ticket_private.push_installations(id) on delete cascade,
 endpoint text not null unique check(length(endpoint) between 20 and 2048),
 p256dh text not null,
 auth_key text not null,
 active boolean not null default true,
 consent_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists hajji_ticket_private.push_visitor_deliveries(
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references hajji_ticket_private.push_jobs(id) on delete cascade,
 device_id uuid not null references hajji_ticket_private.push_visitor_devices(id) on delete cascade,
 state text not null default 'pending' check(state in ('pending','sending','accepted','failed','skipped')),
 updated_at timestamptz not null default now(),
 attempt_nonce text,
 unique(job_id,device_id)
);
create index if not exists push_visitor_deliveries_pending on hajji_ticket_private.push_visitor_deliveries(updated_at) where state in ('pending','sending');
alter table hajji_ticket_private.push_installations enable row level security;
alter table hajji_ticket_private.push_visitor_devices enable row level security;
alter table hajji_ticket_private.push_visitor_deliveries enable row level security;
revoke all on hajji_ticket_private.push_installations,hajji_ticket_private.push_visitor_devices,hajji_ticket_private.push_visitor_deliveries from public,anon,authenticated;

alter table hajji_ticket_private.push_jobs drop constraint if exists push_jobs_audience_check;
alter table hajji_ticket_private.push_jobs drop constraint if exists push_jobs_destination_check;
alter table hajji_ticket_private.push_jobs add constraint push_jobs_audience_check check(audience in ('all','free','paid','member','visitor_lp','visitor_contest'));
alter table hajji_ticket_private.push_jobs add constraint push_jobs_destination_check check(destination in ('home','jaringan','komisi','kelas','ebook','profile','lp','contest'));
alter table hajji_ticket_private.push_jobs drop constraint if exists push_jobs_visitor_scope_check;
alter table hajji_ticket_private.push_jobs add constraint push_jobs_visitor_scope_check check(
 (audience in ('visitor_lp','visitor_contest') and kind='manual' and destination in ('lp','contest') and target_id is null)
 or (audience in ('all','free','paid','member') and destination in ('home','jaringan','komisi','kelas','ebook','profile'))
);

-- The gateway verifies existing member credentials; client stage is never account authority.
create or replace function hajji_ticket_private.push_verified_owner(k text,secret text,ip text) returns text
language plpgsql security definer set search_path='' as $$
declare s jsonb; r jsonb; rid text;
begin
 if coalesce(secret,'') !~ '^[a-f0-9]{64}$' then return null;end if;
 s:=hajji_ticket_private.gateway(k,'get',secret,ip,'{}');r:=s->'registration';rid:=r->>'id';
 if coalesce(rid,'') !~ '^HJ-[A-F0-9]{12}$' or r->'access_suspended' is distinct from 'false'::jsonb
  or (s->>'memberAreaAccess' not in ('paid','affiliate_only')) is not false
  or hajji_ticket_private.push_tier(rid) is null then return null;end if;
 return rid;
end $$;

-- New public requests require the existing server-only gateway cap, same-origin API and opaque device cookie.
create or replace function hajji_ticket_private.push_visitor(k text,token text,secret text,ip text,op text,data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_install hajji_ticket_private.push_installations; rid text; token_digest text; stage text:=data->>'stage'; ep text:=data->>'endpoint';
 p text:=data->>'p256dh'; a text:=data->>'auth'; hits integer; retired boolean:=false;
begin
 if length(coalesce(k,''))<>64 or not exists(select 1 from hajji_ticket_private.settings s where s.id and s.gateway_hash=hajji_ticket_private.hash(k))
  or coalesce(token,'') !~ '^[a-f0-9]{64}$' or coalesce(ip,'') !~ '^[a-f0-9]{64}$'
  or jsonb_typeof(data) is distinct from 'object' or length(data::text)>4096
  or coalesce(op,'') not in ('register','config','status','enable','disable') then return '{"status":"denied"}';end if;
 token_digest:=hajji_ticket_private.hash(token);
 -- No raw IPs, use an isolated bounded-window rate limiter; cap is server-only, isolating guest bucket hashes.
 if op<>'disable' then
  insert into hajji_ticket_private.push_visitor_rate(bucket) values(hajji_ticket_private.hash(k||'visitor-ip:'||ip))
  on conflict(bucket) do update set hits=case when hajji_ticket_private.push_visitor_rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.push_visitor_rate.hits+1 end, started=case when hajji_ticket_private.push_visitor_rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.push_visitor_rate.started end returning hajji_ticket_private.push_visitor_rate.hits into hits;
  if hits>180 then return '{"status":"limit"}';end if;
  insert into hajji_ticket_private.push_visitor_rate(bucket) values(hajji_ticket_private.hash(k||'visitor-device:'||token_digest))
  on conflict(bucket) do update set hits=case when hajji_ticket_private.push_visitor_rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.push_visitor_rate.hits+1 end, started=case when hajji_ticket_private.push_visitor_rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.push_visitor_rate.started end returning hajji_ticket_private.push_visitor_rate.hits into hits;
  if hits>40 then return '{"status":"limit"}';end if;
 end if;
 if op='register' then
  if jsonb_typeof(data->'installed') is distinct from 'boolean' or data->'notice' is distinct from 'true'::jsonb or coalesce(stage,'') not in ('lp','contest') then return '{"status":"invalid"}';end if;
  rid:=hajji_ticket_private.push_verified_owner(k,secret,ip);
  if data->'associate'='true'::jsonb then
   -- A browser member lookup can bind a preexisting guest, but must never create a new device.
   if data->'installed' is distinct from 'false'::jsonb or rid is null then return '{"status":"denied"}';end if;
  else
   if data->'installed'='false'::jsonb and data->'consent' is distinct from 'true'::jsonb then return '{"status":"invalid"}';end if;
   insert into hajji_ticket_private.push_installations(token_hash,public_stage,standalone_seen)
   values(token_digest,stage,(data->>'installed')::boolean) on conflict(token_hash) do nothing;
  end if;
  select * into v_install from hajji_ticket_private.push_installations where token_hash=token_digest for update;
  if v_install.id is null then return '{"status":"denied"}';end if;
  if data->'installed'='true'::jsonb and not v_install.standalone_seen then
   update hajji_ticket_private.push_installations set standalone_seen=true where id=v_install.id;
  end if;
  -- A previous member's device is not turned into an anonymous lead on logout/session expiry.
  if rid is not null then
   update hajji_ticket_private.push_visitor_devices set active=false,updated_at=now() where installation_id=v_install.id and active;
   retired:=found;
   if v_install.registration_id is distinct from rid then
    -- Clear only a member subscription that this exact device previously proved it owned.
    -- Never accept a client-supplied endpoint/account to disable another device.
    update hajji_ticket_private.push_devices set active=false,updated_at=now() where id=v_install.member_device_id and registration_id=v_install.registration_id;
    update hajji_ticket_private.push_installations set registration_id=rid,member_device_id=null,last_seen=now() where id=v_install.id;
   else
    update hajji_ticket_private.push_installations set last_seen=now() where id=v_install.id;
   end if;
   return jsonb_build_object('status','ok','stage',hajji_ticket_private.push_tier(rid),'active',false,'retired',retired,'visitorEligible',false);
  end if;
  update hajji_ticket_private.push_installations set
   public_stage=case when public_stage='contest' or stage='contest' then 'contest' else 'lp' end,last_seen=now()
   where id=v_install.id returning * into v_install;
  return jsonb_build_object('status','ok','stage',v_install.public_stage,'active',
   v_install.registration_id is null and exists(select 1 from hajji_ticket_private.push_visitor_devices d where d.installation_id=v_install.id and d.active and not exists(select 1 from hajji_ticket_private.push_devices m where m.endpoint=d.endpoint)),'retired',false,'visitorEligible',v_install.registration_id is null);
 end if;
 select * into v_install from hajji_ticket_private.push_installations where token_hash=token_digest and last_seen>=now()-interval '180 days' for update;
 if v_install.id is null then return case when op='disable' then '{"status":"ok","active":false,"visitorEligible":false}'::jsonb when op='status' then '{"status":"ok","active":false,"visitorEligible":false}'::jsonb else '{"status":"denied"}'::jsonb end;end if;
 if op='disable' then
  -- This cookie may revoke its own guest record, but the browser subscription must
  -- stay intact if an authenticated account now owns the device or the endpoint changed.
  retired:=v_install.registration_id is null and hajji_ticket_private.push_verified_owner(k,secret,ip) is null
    and (ep is null or (exists(select 1 from hajji_ticket_private.push_visitor_devices v where v.installation_id=v_install.id and v.endpoint=ep)
    and not exists(select 1 from hajji_ticket_private.push_devices d where d.endpoint=ep)));
  update hajji_ticket_private.push_visitor_devices set active=false,updated_at=now() where installation_id=v_install.id and active;
  return jsonb_build_object('status','ok','active',false,'visitorEligible',retired);
 end if;
 if v_install.registration_id is not null then return case when op='status' then '{"status":"ok","active":false,"visitorEligible":false}'::jsonb else '{"status":"denied"}'::jsonb end;end if;
 -- If an authoritative member session exists, require device registration to bind and retire guest first.
 if hajji_ticket_private.push_verified_owner(k,secret,ip) is not null then return case when op='status' then '{"status":"ok","active":false,"visitorEligible":false}'::jsonb else '{"status":"denied"}'::jsonb end;end if;
 if op='config' then return '{"status":"ok"}';end if;
 if op='status' then
  retired:=ep is null or (exists(select 1 from hajji_ticket_private.push_visitor_devices v where v.installation_id=v_install.id and v.endpoint=ep)
   and not exists(select 1 from hajji_ticket_private.push_devices d where d.endpoint=ep));
  return jsonb_build_object('status','ok','active',exists(select 1 from hajji_ticket_private.push_visitor_devices d where d.installation_id=v_install.id and d.active and (ep is null or d.endpoint=ep) and not exists(select 1 from hajji_ticket_private.push_devices m where m.endpoint=d.endpoint)),'visitorEligible',retired);
 end if;
 if data->'consent' is distinct from 'true'::jsonb or ep is null or length(ep)>2048 or ep !~ '^https://[A-Za-z0-9.-]+/[^[:space:]]+$'
  or coalesce(p,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(a,'') !~ '^[A-Za-z0-9_-]{22}$' then return '{"status":"invalid"}';end if;
 -- Serialize claims for an endpoint across public/member tables; visitor cannot move another device's subscription.
 perform pg_advisory_xact_lock(hashtextextended(ep,0));
 if exists(select 1 from hajji_ticket_private.push_devices where endpoint=ep)
  or exists(select 1 from hajji_ticket_private.push_visitor_devices where endpoint=ep and installation_id<>v_install.id) then return '{"status":"conflict"}';end if;
 insert into hajji_ticket_private.push_visitor_devices(installation_id,endpoint,p256dh,auth_key)
 values(v_install.id,ep,p,a)
 on conflict(installation_id) do update set endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth_key=excluded.auth_key,active=true,consent_at=now(),updated_at=now();
 return '{"status":"ok","active":true}';
end $$;

create or replace function public.autojualan_push_visitor(k text,token text,secret text,ip text,op text,data jsonb) returns jsonb
language sql set search_path='' as $$select hajji_ticket_private.push_visitor(k,token,secret,ip,op,data)$$;
revoke all on function hajji_ticket_private.push_verified_owner(text,text,text),hajji_ticket_private.push_visitor(text,text,text,text,text,jsonb),public.autojualan_push_visitor(text,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function hajji_ticket_private.push_visitor(text,text,text,text,text,jsonb),public.autojualan_push_visitor(text,text,text,text,text,jsonb) to anon;

-- Preserve member RPC and authorization; only associate an already-detected installation.
create or replace function hajji_ticket_private.push_member(k text,secret text,ip text,op text,data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rid text; ep text:=data->>'endpoint'; p text:=data->>'p256dh'; a text:=data->>'auth'; existing uuid;
 iid uuid; it text:=data->>'install_token'; previous_owner text;
begin
 if jsonb_typeof(data) is distinct from 'object' or length(data::text)>4096 then return '{"status":"denied"}';end if;
 if length(coalesce(k,''))<>64 or not exists(select 1 from hajji_ticket_private.settings s where s.id and s.gateway_hash=hajji_ticket_private.hash(k)) then return '{"status":"denied"}';end if;
 rid:=hajji_ticket_private.push_verified_owner(k,secret,ip);
 if rid is null then return '{"status":"denied"}';end if;
 if coalesce(op,'') not in ('status','enable','disable') or ep is null or length(ep)>2048 or ep !~ '^https://[A-Za-z0-9.-]+/[^[:space:]]+$' then return '{"status":"invalid"}';end if;
 if op='enable' and (data->'consent' is distinct from 'true'::jsonb or coalesce(p,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(a,'') !~ '^[A-Za-z0-9_-]{22}$') then return '{"status":"invalid"}';end if;
 -- Authenticated member can bind an existing standalone device. Never create an installation on browser visit.
 if coalesce(it,'') ~ '^[a-f0-9]{64}$' then
  select id,registration_id into iid,previous_owner from hajji_ticket_private.push_installations where token_hash=hajji_ticket_private.hash(it) and last_seen>=now()-interval '180 days' for update;
  if iid is not null and previous_owner is distinct from rid then
   -- Disable only the previous member subscription proven linked to this exact device cookie.
   update hajji_ticket_private.push_devices m set active=false,updated_at=now() from hajji_ticket_private.push_installations i where i.id=iid and m.id=i.member_device_id and m.registration_id=previous_owner;
   update hajji_ticket_private.push_installations set registration_id=rid,member_device_id=null,last_seen=now() where id=iid;
   update hajji_ticket_private.push_visitor_devices set active=false,updated_at=now() where installation_id=iid and active;
  end if;
 end if;
 if op='status' then
  select id into existing from hajji_ticket_private.push_devices d where d.registration_id=rid and d.endpoint=ep and d.active;
  if existing is not null and iid is not null then
   update hajji_ticket_private.push_installations set member_device_id=null where member_device_id=existing and id<>iid and registration_id=rid;
   update hajji_ticket_private.push_installations set member_device_id=existing,last_seen=now() where id=iid and registration_id=rid;
  end if;
  return jsonb_build_object('status','ok','active',existing is not null);
 end if;
 if op='disable' then
  update hajji_ticket_private.push_devices set active=false,updated_at=now() where registration_id=rid and endpoint=ep;
  return '{"status":"ok","active":false}';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(ep,0));
 -- Guest and member cannot simultaneously claim an endpoint; guest token cannot authorize member rights.
 if exists(select 1 from hajji_ticket_private.push_devices where endpoint=ep and registration_id<>rid)
  or exists(select 1 from hajji_ticket_private.push_visitor_devices where endpoint=ep and installation_id is distinct from iid and active) then return '{"status":"conflict"}';end if;
 -- Same verified device may re-use its old anonymous endpoint only after explicit member consent.
 if (select count(*) from hajji_ticket_private.push_devices where registration_id=rid and active and endpoint<>ep)>=20 then return '{"status":"limit"}';end if;
 update hajji_ticket_private.push_visitor_devices set active=false,updated_at=now() where endpoint=ep and installation_id=iid and active;
 insert into hajji_ticket_private.push_devices(registration_id,endpoint,p256dh,auth_key)
 values(rid,ep,p,a) on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key,active=true,consent_at=now(),updated_at=now() returning id into existing;
 if iid is not null then
  update hajji_ticket_private.push_installations set member_device_id=null where member_device_id=existing and id<>iid and registration_id=rid;
  update hajji_ticket_private.push_installations set member_device_id=existing,last_seen=now() where id=iid and registration_id=rid;
 end if;
 return '{"status":"ok","active":true}';
end $$;
create or replace function hajji_ticket_private.push_admin(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
   'segments',(select jsonb_object_agg(seg,jsonb_build_object('installed',installed,'opted_in',opted_in)) from (
     select segment.seg,count(z.id) filter(where z.standalone_seen) installed,count(z.id) filter(where z.opted_in) opted_in
     from (values('visitor_lp'),('visitor_contest'),('free'),('paid')) segment(seg)
     left join (
      select i.id,i.standalone_seen,case when i.registration_id is null then 'visitor_'||i.public_stage else hajji_ticket_private.push_tier(i.registration_id) end seg,
       case when i.registration_id is null then v.active is true and not exists(select 1 from hajji_ticket_private.push_devices m where m.endpoint=v.endpoint)
        else d.active is true and d.registration_id=i.registration_id end opted_in
      from hajji_ticket_private.push_installations i
      left join hajji_ticket_private.push_visitor_devices v on v.installation_id=i.id
      left join hajji_ticket_private.push_devices d on d.id=i.member_device_id
      where i.last_seen>=now()-interval '180 days'
     ) z on z.seg=segment.seg group by segment.seg) counts),
   'jobs',coalesce((select jsonb_agg(to_jsonb(z) order by z.created_at desc) from (
    select j.id,j.kind,j.title,j.audience,j.schedule_at,j.created_at,j.expanded_at,j.cancelled_at,
     count(d.id) filter(where d.state='accepted') accepted,count(d.id) filter(where d.state='failed') failed,count(d.id) filter(where d.state in ('pending','sending')) pending,count(d.id) filter(where d.state='skipped') skipped
     from (select * from hajji_ticket_private.push_jobs order by created_at desc limit 30) j left join (select id,job_id,state from hajji_ticket_private.push_deliveries union all select id,job_id,state from hajji_ticket_private.push_visitor_deliveries) d on d.job_id=j.id group by j.id,j.kind,j.title,j.audience,j.schedule_at,j.created_at,j.expanded_at,j.cancelled_at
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
   or (message_title||message_body)~'[[:cntrl:]]' or (case when audience_value in ('visitor_lp','visitor_contest') then coalesce(dest,'') not in ('lp','contest') else coalesce(dest,'') not in ('home','jaringan','komisi','kelas','ebook','profile') end)
   or coalesce(audience_value,'') not in ('all','free','paid','member','visitor_lp','visitor_contest') or (audience_value='member' and (coalesce(target_value,'') !~ '^HJ-[A-F0-9]{12}$' or hajji_ticket_private.push_tier(target_value) is null)) then raise exception 'Periksa isi, tujuan, dan penerima notifikasi.';end if;
  job_uuid:=(data->>'id')::uuid;at_time:=coalesce(nullif(data->>'schedule_at','')::timestamptz,now());
  if at_time<now()-interval '2 minutes' or at_time>now()+interval '365 days' then raise exception 'Waktu penjadwalan tidak valid.';end if;
  if (select count(*) from hajji_ticket_private.push_jobs where kind='manual' and created_at>now()-interval '1 hour')>=20 then raise exception 'Batas pengiriman manual tercapai. Coba lagi nanti.';end if;
  if audience_value in ('visitor_lp','visitor_contest') and (
   (select count(*) from hajji_ticket_private.push_jobs where audience=audience_value and created_at>now()-interval '1 day' and cancelled_at is null)>=3
   or (select count(*) from hajji_ticket_private.push_jobs where audience=audience_value and (schedule_at at time zone 'Asia/Jakarta')::date=(at_time at time zone 'Asia/Jakarta')::date and cancelled_at is null)>=3
  ) then raise exception 'Batas notifikasi promosi perangkat tercapai.';end if;
  insert into hajji_ticket_private.push_jobs(id,kind,title,body,destination,audience,target_id,schedule_at,created_by)
  values(job_uuid,'manual',message_title,message_body,dest,audience_value,case when audience_value='member' then target_value end,at_time,uid)
  on conflict(id) do nothing;
  return jsonb_build_object('ok',true,'id',job_uuid);
 end if;
 raise exception 'Tindakan tidak tersedia.';
end $$;


create or replace function hajji_ticket_private.push_visitor_allowed(did uuid,jid uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(
  select 1 from hajji_ticket_private.push_visitor_devices d
  join hajji_ticket_private.push_installations i on i.id=d.installation_id
  join hajji_ticket_private.push_jobs j on j.id=jid
  where d.id=did and d.active and i.registration_id is null and i.last_seen>=now()-interval '180 days'
   and j.kind='manual' and j.audience='visitor_'||i.public_stage and j.destination in ('lp','contest')
   and j.cancelled_at is null and j.schedule_at<=now()
   and d.consent_at<=coalesce(j.expanded_at,now())
   and not exists(select 1 from hajji_ticket_private.push_devices m where m.endpoint=d.endpoint)
 )
$$;
revoke all on function hajji_ticket_private.push_visitor_allowed(uuid,uuid) from public,anon,authenticated;
-- Hash the exact claimed subscription and consent version; never log keys or forward them to admin.
create or replace function hajji_ticket_private.push_device_version(owner text,ep text,p text,a text,updated timestamptz,consented timestamptz) returns text
language sql stable set search_path='' as $$
 select hajji_ticket_private.hash(jsonb_build_array(owner,ep,p,a,extract(epoch from updated),extract(epoch from consented))::text)
$$;
revoke all on function hajji_ticket_private.push_device_version(text,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;

create or replace function hajji_ticket_private.push_worker_run(ticket text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare job_row record; rows jsonb; guest_rows jsonb; ret int; d_id uuid; wanted_state text;
begin
 if op='claim' then
  -- A crashed or ambiguous delivery is not blindly retried.
  update hajji_ticket_private.push_deliveries set state='failed',updated_at=now() where state='sending' and updated_at<now()-interval '2 minutes';
  for job_row in select * from hajji_ticket_private.push_jobs x where x.audience in ('all','free','paid','member') and x.schedule_at<=now() and x.expanded_at is null and x.cancelled_at is null order by x.schedule_at limit 20 for update skip locked loop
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
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'job_id',j.id,'title',j.title,'body',j.body,'destination',j.destination,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth_key,'device_version',hajji_ticket_private.push_device_version(d.registration_id,d.endpoint,d.p256dh,d.auth_key,d.updated_at,d.consent_at))),'[]') into rows
  from claimed x join hajji_ticket_private.push_jobs j on j.id=x.job_id join hajji_ticket_private.push_devices d on d.id=x.device_id;
  -- Separate manual guest queue. No guest can receive member or automatic event jobs.
  update hajji_ticket_private.push_visitor_deliveries set state='failed',updated_at=now() where state='sending' and updated_at<now()-interval '2 minutes';
  for job_row in select * from hajji_ticket_private.push_jobs x where x.audience in ('visitor_lp','visitor_contest') and x.kind='manual' and x.schedule_at<=now() and x.expanded_at is null and x.cancelled_at is null order by x.schedule_at limit 20 for update skip locked loop
   insert into hajji_ticket_private.push_visitor_deliveries(job_id,device_id)
   select job_row.id,d.id from hajji_ticket_private.push_visitor_devices d
   where hajji_ticket_private.push_visitor_allowed(d.id,job_row.id)
   on conflict(job_id,device_id) do nothing;
   update hajji_ticket_private.push_jobs set expanded_at=now() where id=job_row.id;
  end loop;
  update hajji_ticket_private.push_visitor_deliveries x set state='skipped',updated_at=now() where x.state='pending' and not hajji_ticket_private.push_visitor_allowed(x.device_id,x.job_id);
  with selected as (
   select x.id from hajji_ticket_private.push_visitor_deliveries x
   where x.state='pending' and hajji_ticket_private.push_visitor_allowed(x.device_id,x.job_id)
   order by x.updated_at limit greatest(0,20-jsonb_array_length(rows)) for update skip locked
  ), claimed as (
   update hajji_ticket_private.push_visitor_deliveries x set state='sending',updated_at=now(),attempt_nonce=hajji_ticket_private.hash(ticket) from selected s where x.id=s.id returning x.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'job_id',j.id,'title',j.title,'body',j.body,'destination',j.destination,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth_key,'delivery_type','visitor','device_version',hajji_ticket_private.push_device_version(d.installation_id::text,d.endpoint,d.p256dh,d.auth_key,d.updated_at,d.consent_at))),'[]') into guest_rows
  from claimed x join hajji_ticket_private.push_jobs j on j.id=x.job_id join hajji_ticket_private.push_visitor_devices d on d.id=x.device_id;
  return jsonb_build_object('deliveries',rows||guest_rows);
 elsif op='validate_visitor' then
  if coalesce(data->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(data->>'device_version','') !~ '^[a-f0-9]{64}$' then return '{"ok":false}';end if;
  return jsonb_build_object('ok',exists(select 1 from hajji_ticket_private.push_visitor_deliveries x join hajji_ticket_private.push_visitor_devices d on d.id=x.device_id
   where x.id=(data->>'id')::uuid and x.state='sending' and x.attempt_nonce=hajji_ticket_private.hash(ticket)
   and hajji_ticket_private.push_visitor_allowed(x.device_id,x.job_id)
   and hajji_ticket_private.push_device_version(d.installation_id::text,d.endpoint,d.p256dh,d.auth_key,d.updated_at,d.consent_at)=data->>'device_version'));
 elsif op='validate_member' then
  if coalesce(data->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(data->>'device_version','') !~ '^[a-f0-9]{64}$' then return '{"ok":false}';end if;
  return jsonb_build_object('ok',exists(
   select 1 from hajji_ticket_private.push_deliveries x
   join hajji_ticket_private.push_devices d on d.id=x.device_id
   join hajji_ticket_private.push_jobs j on j.id=x.job_id
   where x.id=(data->>'id')::uuid and x.state='sending' and x.attempt_nonce=hajji_ticket_private.hash(ticket)
    and d.active and d.registration_id=x.registration_id and hajji_ticket_private.push_tier(d.registration_id) is not null
    and j.cancelled_at is null and j.audience in ('all','free','paid','member')
    and d.consent_at<=case when j.kind='manual' then coalesce(j.expanded_at,now()) else j.created_at end
    and (j.kind='manual' or exists(select 1 from hajji_ticket_private.push_config where id and automatic))
    and (j.audience='all' or j.audience=hajji_ticket_private.push_tier(d.registration_id) or (j.audience='member' and j.target_id=d.registration_id))
    and hajji_ticket_private.push_device_version(d.registration_id,d.endpoint,d.p256dh,d.auth_key,d.updated_at,d.consent_at)=data->>'device_version'
  ));
 elsif op='finish' then
  if coalesce(data->>'id','') !~* '^[0-9a-f-]{36}$' or coalesce(data->>'state','') not in ('accepted','failed','skipped','expired') then raise exception 'Status tidak valid.';end if;
  d_id:=(data->>'id')::uuid;wanted_state:=data->>'state';
  if data->>'delivery_type'='visitor' then
   if wanted_state='expired' then update hajji_ticket_private.push_visitor_devices d set active=false,updated_at=now() from hajji_ticket_private.push_visitor_deliveries x
    where x.id=d_id and x.device_id=d.id and x.attempt_nonce=hajji_ticket_private.hash(ticket) and x.state='sending' and d.updated_at<=x.updated_at
    and hajji_ticket_private.push_device_version(d.installation_id::text,d.endpoint,d.p256dh,d.auth_key,d.updated_at,d.consent_at)=data->>'device_version';end if;
   update hajji_ticket_private.push_visitor_deliveries set state=case when wanted_state='expired' then 'failed' else wanted_state end,updated_at=now()
    where id=d_id and attempt_nonce=hajji_ticket_private.hash(ticket) and state='sending';
   return jsonb_build_object('ok',found);
  end if;
  if wanted_state='expired' then update hajji_ticket_private.push_devices d set active=false,updated_at=now() from hajji_ticket_private.push_deliveries x where x.id=d_id and x.device_id=d.id and x.registration_id=d.registration_id and x.attempt_nonce=hajji_ticket_private.hash(ticket) and x.state='sending' and d.updated_at<=x.updated_at
   and hajji_ticket_private.push_device_version(d.registration_id,d.endpoint,d.p256dh,d.auth_key,d.updated_at,d.consent_at)=data->>'device_version';end if;
  update hajji_ticket_private.push_deliveries set state=case when wanted_state='expired' then 'failed' else wanted_state end,updated_at=now() where id=d_id and attempt_nonce=hajji_ticket_private.hash(ticket) and state='sending';
  return jsonb_build_object('ok',found);
 end if;
 raise exception 'Operasi tidak tersedia.';
end $$;

create or replace function hajji_ticket_private.push_wake() returns void language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 -- Drop expired pseudonymous records and rate buckets in bounded batches, even without due jobs.
 delete from hajji_ticket_private.push_installations where id in (
  select id from hajji_ticket_private.push_installations where last_seen<now()-interval '180 days' order by last_seen limit 200
 );
 delete from hajji_ticket_private.push_visitor_rate where bucket in (
  select bucket from hajji_ticket_private.push_visitor_rate where started<now()-interval '1 day' order by started limit 500
 );
 if not exists(select 1 from hajji_ticket_private.push_jobs where expanded_at is null and cancelled_at is null and schedule_at<=now()) and not exists(select 1 from hajji_ticket_private.push_deliveries where state='pending' or (state='sending' and updated_at<now()-interval '2 minutes'))
 and not exists(select 1 from hajji_ticket_private.push_visitor_deliveries where state='pending' or (state='sending' and updated_at<now()-interval '2 minutes')) then return;end if;
 update hajji_ticket_private.push_worker_lease set token_hash=hajji_ticket_private.hash(t),expires_at=now()+interval '65 seconds' where id and (expires_at is null or expires_at<now());
 if found then perform net.http_post(url:='https://autojualan.biz.id/api/push?action=worker',body:=jsonb_build_object('ticket',t),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=45000);end if;
end $$;


commit;
