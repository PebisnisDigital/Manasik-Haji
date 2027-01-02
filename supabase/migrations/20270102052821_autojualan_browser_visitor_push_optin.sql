-- Browser web push opt-in: no implicit device registration or false installed counts.
begin;
set local lock_timeout='3s';
do $guard$ begin
 if md5(pg_get_functiondef('hajji_ticket_private.push_visitor(text,text,text,text,text,jsonb)'::regprocedure)) <> 'a47fd8b8d3aedf3f95d786269c3a6ebc' or md5(pg_get_functiondef('hajji_ticket_private.push_admin(text,jsonb)'::regprocedure)) <> '92221483d6e9d6013712807edbbed1f6' then
  raise exception 'Unexpected push function baseline; review migration before applying.';
 end if;
end $guard$;
alter table hajji_ticket_private.push_installations add column if not exists standalone_seen boolean not null default true;
-- Every existing row was registered only by the old installed flow. Future browser-only rows are false.
alter table hajji_ticket_private.push_installations alter column standalone_seen set default false;

CREATE OR REPLACE FUNCTION hajji_ticket_private.push_visitor(k text, token text, secret text, ip text, op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.push_admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

commit;
