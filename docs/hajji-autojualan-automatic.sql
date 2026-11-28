create extension if not exists pg_cron;
create extension if not exists pg_net;
alter table hajji_ticket_private.autojualan_settings add column if not exists auto_enabled boolean not null default false;
alter table hajji_ticket_private.autojualan_campaigns add column if not exists auto_registration_id text;
alter table hajji_ticket_private.autojualan_campaigns add column if not exists auto_target_id text;
alter table hajji_ticket_private.autojualan_campaigns alter column actor drop not null;
alter table hajji_ticket_private.autojualan_campaigns add constraint autojualan_campaign_actor_check check(actor is not null or (auto_registration_id is not null and auto_target_id is not null));
create unique index autojualan_one_package_per_target on hajji_ticket_private.autojualan_campaigns(auto_registration_id,auto_target_id) where auto_registration_id is not null;
create table hajji_ticket_private.autojualan_worker_lease(id boolean primary key default true check(id), token_hash text, expires_at timestamptz, opened boolean not null default false, heartbeat timestamptz);
insert into hajji_ticket_private.autojualan_worker_lease(id) values(true);
alter table hajji_ticket_private.autojualan_worker_lease enable row level security;
revoke all on hajji_ticket_private.autojualan_worker_lease from public,anon,authenticated;
create or replace function hajji_ticket_private.autojualan_live(p hajji_ticket_private.autojualan_plan) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from hajji_ticket_private.threads_connections x join hajji_ticket_private.registrations r on r.id=x.registration_id join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where x.registration_id=p.registration_id and r.status='approved' and not r.access_suspended and x.status='connected' and x.platform=p.platform and x.account_id=p.account_snapshot and x.consent_at=p.consent_snapshot and a.active and a.approved_at is not null and coalesce(a.coupon_code,a.code,r.id)=p.coupon_snapshot and a.parent_coupon_code=p.parent_snapshot and (case when a.code is null or a.code like 'HJ-%' then 'https://hajji.digital/index.html?ref='||r.id else 'https://hajji.digital/'||lower(a.code) end)=p.link_snapshot and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled) and (p.platform='threads' and p.target_id='feed' or p.platform='whatsapp' and exists(select 1 from jsonb_array_elements(x.targets) v where v->>'id'=p.target_id and ((v->>'type'='status' and p.target_id='status') or (v->>'type'='group' and p.target_id like '%@g.us')))));
$$;
create or replace function hajji_ticket_private.autojualan_wake() returns void language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 if not exists(select 1 from hajji_ticket_private.autojualan_plan p join hajji_ticket_private.autojualan_campaigns c on c.id=p.campaign_id where c.auto_registration_id is not null and p.delivery_state in ('draft','sending','cancelling','scheduled','publishing') and (p.delivery_state<>'scheduled' or p.schedule_at<=now() or c.dispatch_state='paused' or not hajji_ticket_private.autojualan_live(p) or not exists(select 1 from hajji_ticket_private.autojualan_settings where id and auto_enabled and planner_enabled))) then return;end if;
 update hajji_ticket_private.autojualan_worker_lease set token_hash=hajji_ticket_private.hash(t),expires_at=now()+interval '65 seconds',opened=false where id and (expires_at is null or expires_at<now());
 if not found then return;end if;
 perform net.http_post(url:='https://hajji.digital/api/threads?action=auto-worker',body:=jsonb_build_object('ticket',t),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=45000);
end $$;
revoke all on function hajji_ticket_private.autojualan_wake() from public,anon,authenticated;
create or replace function hajji_ticket_private.autojualan_member(rid text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare m record; t record; b record; cfg hajji_ticket_private.autojualan_settings; dest text; slots jsonb; cid uuid; d date:=(now() at time zone 'Asia/Jakarta')::date+1; n int; ix int; rendered text; stamp timestamptz; total int:=0; actual int; expected int; targets jsonb; sig text; prefix text;
begin
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
 select * into cfg from hajji_ticket_private.autojualan_settings where id;
 if op='auto-status' then
  return jsonb_build_object('enabled',cfg.auto_enabled,'packages',coalesce((select jsonb_agg(to_jsonb(z) order by z.start_date,z.target_id) from (select c.id,c.auto_target_id target_id,c.destination,c.dispatch_state,c.start_date,c.duration,count(p.id) total,count(p.id) filter(where p.delivery_state in ('scheduled','publishing','published')) accepted,count(p.id) filter(where p.delivery_state='published') published,count(p.id) filter(where p.delivery_state='draft') queued,count(p.id) filter(where p.delivery_state in ('failed','uncertain','sending','cancelling')) issues,count(p.id) filter(where p.delivery_state='cancelled') cancelled from hajji_ticket_private.autojualan_campaigns c left join hajji_ticket_private.autojualan_plan p on p.campaign_id=c.id where c.auto_registration_id=rid group by c.id)z),'[]'::jsonb));
 elsif op='auto-stop' then
  if data->>'confirm' is distinct from 'true' then raise exception 'Konfirmasi penghentian diperlukan.';end if;
  update hajji_ticket_private.autojualan_campaigns set dispatch_state='paused' where auto_registration_id=rid;
  update hajji_ticket_private.autojualan_plan p set delivery_state='cancelled',delivery_note='Izin otomatis dicabut sebelum dikirim.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns c where c.id=p.campaign_id and c.auto_registration_id=rid and p.delivery_state='draft';
  perform hajji_ticket_private.autojualan_wake();
  return jsonb_build_object('ok',true);
 elsif op<>'auto-activate' then raise exception 'Operasi otomatis tidak dikenal.';end if;
 if not cfg.auto_enabled or not cfg.planner_enabled then raise exception 'AUTOJUALAN otomatis belum diaktifkan oleh admin.';end if;
 if data->>'consent' is distinct from 'true' then raise exception 'Persetujuan publikasi 30 hari diperlukan.';end if;
 select x.*,r.name,coalesce(a.coupon_code,a.code,r.id) coupon,a.parent_coupon_code,case when a.code is null or a.code like 'HJ-%' then 'https://hajji.digital/index.html?ref='||r.id else 'https://hajji.digital/'||lower(a.code) end link into m from hajji_ticket_private.threads_connections x join hajji_ticket_private.registrations r on r.id=x.registration_id join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where x.registration_id=rid and x.status='connected' and x.account_id~'^[a-f0-9]{24}$' and x.consent_at is not null and r.status='approved' and not r.access_suspended and a.active and a.approved_at is not null and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled);
 if not found then raise exception 'Koneksi atau kupon affiliate belum siap.';end if;
 if exists(select 1 from hajji_ticket_private.autojualan_campaigns where auto_registration_id=rid) then return jsonb_build_object('ok',true,'already',true);end if;
 if exists(select 1 from hajji_ticket_private.autojualan_plan where registration_id=rid and schedule_at>now() and delivery_state not in ('cancelled','failed')) then raise exception 'Ada jadwal lama. Hubungi admin untuk menghindari duplikasi.';end if;
 targets=case when m.platform='threads' then '[{"id":"feed","name":"Threads Feed","type":"feed"}]'::jsonb else m.targets end;
 if data->'target_ids' is null or jsonb_typeof(data->'target_ids')<>'array' then raise exception 'Konfirmasi daftar tujuan diperlukan.';end if;
 select coalesce(jsonb_agg(v->>'id' order by v->>'id'),'[]'::jsonb) into targets from jsonb_array_elements(targets) v where (m.platform='threads' and v->>'id'='feed') or (m.platform='whatsapp' and (v->>'type'='status' and v->>'id'='status' or v->>'type'='group' and v->>'id' like '%@g.us'));
 if jsonb_array_length(targets)=0 or targets is distinct from (select coalesce(jsonb_agg(v order by v),'[]'::jsonb) from jsonb_array_elements_text(data->'target_ids') v) then raise exception 'Tujuan berubah atau belum dipilih. Muat ulang lalu konfirmasi.';end if;
 for t in select v->>'id' id,v->>'name' name,v->>'type' type from jsonb_array_elements(case when m.platform='threads' then '[{"id":"feed","name":"Threads Feed","type":"feed"}]'::jsonb else m.targets end) v where targets ? (v->>'id') loop
  dest=case when m.platform='threads' then 'threads' when t.id='status' then 'wa_status' else 'wa_group' end;
  slots=case dest when 'threads' then cfg.threads_times when 'wa_status' then cfg.status_times else cfg.group_times end;
  prefix=case dest when 'threads' then 'H' when 'wa_status' then 'S' else 'G' end;
  expected=case dest when 'threads' then 150 when 'wa_status' then 120 else 60 end;
  if jsonb_array_length(slots)<>expected/30 then raise exception 'Frekuensi otomatis harus 5 Threads, 4 Status, atau 2 Grup per hari untuk paket ini.';end if;
  select count(*) into actual from hajji_ticket_private.autojualan_content where destination=dest and not archived and title~('^'||prefix||'(0[1-9]|[12][0-9]|30) / ');
  if actual<>expected then raise exception 'Paket konten % belum lengkap (% dari %).',dest,actual,expected;end if;
  insert into hajji_ticket_private.autojualan_campaigns(name,platform,start_date,duration,threads_daily,whatsapp_daily,actor,destination,daily_times,dispatch_state,approved_at,auto_registration_id,auto_target_id) values(left('AUTO · '||m.name||' · '||t.name,120),m.platform,d,30,case when dest='threads' then 5 else 1 end,case when dest='wa_group' then 2 else 1 end,null,dest,slots,'approved',now(),rid,t.id) returning id into cid;
  ix=0;n=jsonb_array_length(slots);
  for b in select * from hajji_ticket_private.autojualan_content where destination=dest and not archived and title~('^'||prefix||'(0[1-9]|[12][0-9]|30) / ') order by title loop
   if substring(b.title,2,2)::integer<>ix/n+1 then raise exception 'Urutan konten % tidak lengkap.',dest;end if;
   rendered=replace(replace(replace(b.body,'{{NAMA_MEMBER}}',m.name),'{{KODE_KUPON}}',m.coupon),'{{LINK_AFFILIATE}}',m.link);
   if m.platform='threads' and length(rendered)>500 then raise exception 'Konten Threads terlalu panjang setelah personalisasi.';end if;
   stamp=((d+ix/n)+(slots->>(ix%n))::time) at time zone 'Asia/Jakarta';
   insert into hajji_ticket_private.autojualan_plan(campaign_id,registration_id,member_name,platform,target_id,target_name,content_title,body,media_url,media_type,schedule_at,account_snapshot,consent_snapshot,coupon_snapshot,parent_snapshot,link_snapshot) values(cid,rid,m.name,m.platform,t.id,left(t.name,150),b.title,rendered,b.media_url,b.media_type,stamp,m.account_id,m.consent_at,m.coupon,m.parent_coupon_code,m.link);
   ix=ix+1;total=total+1;
  end loop;
 end loop;
 perform hajji_ticket_private.autojualan_wake();
 return jsonb_build_object('ok',true,'created',total);
end $$;
revoke all on function hajji_ticket_private.autojualan_member(text,text,jsonb) from public,anon,authenticated;
create or replace function public.hajji_autojualan_worker(k text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare p hajji_ticket_private.autojualan_plan; c hajji_ticket_private.autojualan_campaigns; t text:=data->>'ticket'; n text:=data->>'nonce'; x text:=data->>'state'; sid text:=data->>'schedule_id'; kind text;
begin
 if k is null or length(k)<>64 or not exists(select 1 from hajji_ticket_private.settings where id and gateway_hash<>'' and gateway_hash=hajji_ticket_private.hash(k)) or t is null or t!~'^[a-f0-9]{64}$' then raise exception 'Forbidden' using errcode='42501';end if;
 if op='open' then
  update hajji_ticket_private.autojualan_worker_lease set opened=true,heartbeat=now() where id and token_hash=hajji_ticket_private.hash(t) and expires_at>now() and not opened;
  if not found then raise exception 'Lease invalid' using errcode='42501';end if;
  return jsonb_build_object('ok',true);
 end if;
 if not exists(select 1 from hajji_ticket_private.autojualan_worker_lease where id and opened and token_hash=hajji_ticket_private.hash(t) and expires_at>now()) then raise exception 'Lease invalid' using errcode='42501';end if;
 if op='release' then
  update hajji_ticket_private.autojualan_worker_lease set token_hash=null,expires_at=null,opened=false,heartbeat=now() where id and token_hash=hajji_ticket_private.hash(t);return jsonb_build_object('ok',true);
 elsif op='next' then
  update hajji_ticket_private.autojualan_plan q set delivery_state='uncertain',delivery_note='Worker terputus; periksa Repliz, jangan kirim ulang.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and q.delivery_state in ('sending','cancelling') and q.delivery_updated_at<now()-interval '2 minutes';
  update hajji_ticket_private.autojualan_campaigns a set dispatch_state='paused' where a.auto_registration_id is not null and a.dispatch_state='approved' and (not exists(select 1 from hajji_ticket_private.autojualan_settings where id and auto_enabled and planner_enabled) or exists(select 1 from hajji_ticket_private.autojualan_plan q where q.campaign_id=a.id and q.delivery_state in ('draft','scheduled','sending','publishing') and not hajji_ticket_private.autojualan_live(q)));
  update hajji_ticket_private.autojualan_plan q set delivery_state='cancelled',delivery_note='Paket dihentikan sebelum pengiriman.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and a.dispatch_state='paused' and q.delivery_state='draft';
  update hajji_ticket_private.autojualan_plan q set delivery_state='failed',delivery_note='Waktu jadwal lewat sebelum pengiriman.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and q.delivery_state='draft' and q.schedule_at<now()+interval '15 minutes';
  select q.* into p from hajji_ticket_private.autojualan_plan q join hajji_ticket_private.autojualan_campaigns a on a.id=q.campaign_id where a.auto_registration_id is not null and ((a.dispatch_state='paused' and q.delivery_state='scheduled' and q.repliz_id is not null) or (q.delivery_state in ('scheduled','publishing') and q.schedule_at<now() and q.repliz_id is not null and coalesce(q.delivery_updated_at,'epoch')<now()-interval '5 minutes') or (a.dispatch_state='approved' and q.delivery_state='draft' and q.schedule_at between now()+interval '15 minutes' and now()+interval '31 days' and not exists(select 1 from hajji_ticket_private.autojualan_plan z where z.campaign_id=a.id and z.delivery_state in ('uncertain','sending','cancelling','failed') and z.schedule_at>now()))) order by case when a.dispatch_state='paused' and q.delivery_state='scheduled' then 0 when q.delivery_state='draft' then 1 else 2 end,q.schedule_at,q.id limit 1;
  if not found then return jsonb_build_object('empty',true);end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
  select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
  select * into c from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id for update;
  if c.dispatch_state='paused' and p.delivery_state='scheduled' then kind='cancel';
  elsif p.delivery_state in ('scheduled','publishing') and p.schedule_at<now() then kind='sync';
  elsif c.dispatch_state='approved' and p.delivery_state='draft' and hajji_ticket_private.autojualan_live(p) and exists(select 1 from hajji_ticket_private.autojualan_settings where id and auto_enabled and planner_enabled) then kind='submit';
  else return jsonb_build_object('empty',true);end if;
  if n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Nonce invalid';end if;
  if kind='submit' then
   if exists(select 1 from hajji_ticket_private.autojualan_plan z where z.id<>p.id and z.account_snapshot=p.account_snapshot and z.target_id=p.target_id and z.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (z.schedule_at=p.schedule_at or (z.body=p.body and (z.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date))) or (select count(*) from hajji_ticket_private.autojualan_plan z where z.id<>p.id and z.account_snapshot=p.account_snapshot and z.target_id=p.target_id and z.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (z.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date)>=(case when p.platform='threads' then 5 when p.target_id='status' then 4 else 2 end) then update hajji_ticket_private.autojualan_plan set delivery_state='failed',delivery_note='Konflik jadwal / batas harian.',delivery_updated_at=now() where id=p.id;return jsonb_build_object('empty',true);end if;
  end if;
  update hajji_ticket_private.autojualan_plan set delivery_state=case kind when 'submit' then 'sending' when 'cancel' then 'cancelling' else delivery_state end,bridge_nonce=n,delivery_updated_at=now() where id=p.id;
  return jsonb_build_object('id',p.id,'kind',kind,'account_id',p.account_snapshot,'platform',p.platform,'target_id',p.target_id,'target_name',p.target_name,'schedule_at',p.schedule_at,'body',p.body,'media_url',p.media_url,'media_type',p.media_type,'schedule_id',p.repliz_id);
 end if;
 select * into p from hajji_ticket_private.autojualan_plan where id=(data->>'id')::uuid;
 if not found then raise exception 'Schedule not found';end if;
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
 select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
 select * into c from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id;
 if c.auto_registration_id is null or n is null or p.bridge_nonce is distinct from n then raise exception 'Invalid worker claim';end if;
 if op='verify' then return jsonb_build_object('ok',p.delivery_state='sending' and c.dispatch_state='approved' and hajji_ticket_private.autojualan_live(p) and exists(select 1 from hajji_ticket_private.autojualan_settings where id and auto_enabled and planner_enabled));end if;
 if op<>'finish' or x is null then raise exception 'Invalid worker action';end if;
 if p.delivery_state='sending' and (x not in ('scheduled','failed','uncertain','cancelled') or (x='scheduled' and (sid is null or sid!~'^[a-f0-9]{24}$'))) then raise exception 'Invalid submission result';end if;
 if p.delivery_state='cancelling' and x not in ('cancelled','uncertain','publishing','published','failed') then raise exception 'Invalid cancellation result';end if;
 if p.delivery_state in ('scheduled','publishing') and x not in ('scheduled','publishing','published','failed','uncertain') then raise exception 'Invalid sync result';end if;
 if p.delivery_state not in ('sending','cancelling','scheduled','publishing') then raise exception 'Invalid delivery state';end if;
 update hajji_ticket_private.autojualan_plan set delivery_state=x,repliz_id=case when p.delivery_state='sending' and x='scheduled' then sid else repliz_id end,delivery_note=left(data->>'note',300),bridge_nonce=null,delivery_updated_at=now() where id=p.id;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.hajji_autojualan_worker(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.hajji_autojualan_worker(text,text,jsonb) to anon;
create or replace function hajji_ticket_private.threads_gateway(k text,op text,secret text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare rid text; sh text; c hajji_ticket_private.threads_connections; st text:=data->>'state'; aid text:=data->>'account_id'; p text:=coalesce(data->>'platform','threads'); tok text:=data->>'token'; ident text:=data->>'identity'; scope text:=coalesce(data->>'scope','all'); next_targets jsonb;
begin
 if k is null or length(k)<>64 or not exists(select 1 from hajji_ticket_private.settings where id and gateway_hash<>'' and gateway_hash=hajji_ticket_private.hash(k)) then raise exception 'Forbidden' using errcode='42501';end if;
 if secret is null or secret!~'^[a-f0-9]{64}$' then return jsonb_build_object('error','Akses member diperlukan.');end if;
 sh:=hajji_ticket_private.hash(secret);
 select r.id into rid from hajji_ticket_private.registrations r where r.status='approved' and not coalesce(r.access_suspended,false) and (r.secret_hash=sh or exists(select 1 from hajji_ticket_private.sessions s join hajji_ticket_private.links l on l.token_hash=s.link_hash where s.secret_hash=sh and l.registration_id=r.id and not l.revoked));
 if rid is null then return jsonb_build_object('error','Tiket aktif diperlukan.');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
 select * into c from hajji_ticket_private.threads_connections where registration_id=rid;
 if op in ('auto-status','auto-activate','auto-stop') then begin return hajji_ticket_private.autojualan_member(rid,op,data);exception when raise_exception then return jsonb_build_object('error',sqlerrm);end;end if;
 if op='status' then return jsonb_build_object('status',case when c.status='pending' and c.platform='threads' and c.expires_at<=now() then 'none' else coalesce(c.status,'none') end,'platform',case when c.status='pending' and c.platform='threads' and c.expires_at<=now() then null else c.platform end,'account_id',c.account_id,'username',c.username,'targets',coalesce(c.targets,'[]'::jsonb),'resumable',coalesce(c.session_hash=sh,false));end if;
 if p not in ('threads','whatsapp') then return jsonb_build_object('error','Platform tidak valid.');end if;
 if op<>'start' and c.platform is distinct from p then return jsonb_build_object('error','Platform lain sedang dipilih.');end if;
 if op='start' then
  if st is null or st!~'^[a-f0-9]{64}$' or data->>'consent' is distinct from 'true' then return jsonb_build_object('error','Persetujuan diperlukan.');end if;
  if c.status in ('connected','processing','disconnecting') or (c.status='pending' and (c.expires_at>now() or c.platform='whatsapp' and c.provider_session is not null)) then return jsonb_build_object('error','Akun sudah terhubung atau sedang diproses.');end if;
  insert into hajji_ticket_private.threads_connections(registration_id,state_hash,session_hash,expires_at,status,platform) values(rid,hajji_ticket_private.hash(st),sh,now()+case when p='whatsapp' then interval '5 minutes' else interval '10 minutes' end,'pending',p) on conflict(registration_id) do update set state_hash=excluded.state_hash,session_hash=excluded.session_hash,expires_at=excluded.expires_at,status='pending',platform=p,provider_session=null,provider_identity=null,targets='[]'::jsonb,consent_at=now(),updated_at=now();
  return jsonb_build_object('ok',true);
 elsif op='cancel_unstarted' then
  delete from hajji_ticket_private.threads_connections where registration_id=rid and status='pending' and session_hash=sh and state_hash=hajji_ticket_private.hash(st) and provider_session is null;
  return jsonb_build_object('ok',true);
 elsif op='wa_store' then
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.state_hash is distinct from hajji_ticket_private.hash(st) or c.expires_at<=now() or c.provider_session is not null or tok is null or length(tok) not between 16 and 4096 then return jsonb_build_object('error','Sesi QR tidak valid.');end if;
  update hajji_ticket_private.threads_connections set provider_session=tok where registration_id=rid;
  return jsonb_build_object('ok',true);
 elsif op='wa_get' then
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.provider_session is null then return jsonb_build_object('error','Buka sesi QR dari perangkat yang memulainya.');end if;
  return jsonb_build_object('token',c.provider_session,'expired',c.expires_at<=now());
 elsif op='wa_expire' then
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.provider_session is distinct from tok then return jsonb_build_object('error','Sesi QR tidak valid.');end if;
  delete from hajji_ticket_private.threads_connections where registration_id=rid;return jsonb_build_object('ok',true);
 elsif op='wa_claim' then
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.provider_session is distinct from tok or c.expires_at<=now() or ident is null or length(ident) not between 5 and 128 then return jsonb_build_object('error','Sesi QR kedaluwarsa atau tidak valid.');end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ident,48173));
  if exists(select 1 from hajji_ticket_private.threads_connections where provider_identity=ident and registration_id<>rid) then return jsonb_build_object('error','Nomor ini sudah dipakai member lain.');end if;
  update hajji_ticket_private.threads_connections set status='processing',provider_identity=ident,expires_at=null,state_hash=null,updated_at=now() where registration_id=rid;
  return jsonb_build_object('ok',true);
 elsif op='targets' then
  if p<>'whatsapp' or c.status is distinct from 'connected' or scope not in ('all','group','status') or data->'targets' is null or jsonb_typeof(data->'targets')<>'array' or jsonb_array_length(data->'targets')>20 then return jsonb_build_object('error','Pilihan tujuan tidak valid.');end if;
  if data ? 'expected_account' and c.account_id is distinct from data->>'expected_account' then return jsonb_build_object('error','Akun berubah. Muat ulang AUTOJUALAN.');end if;
  if exists(select 1 from jsonb_array_elements(data->'targets') v where not coalesce((v->>'type'='status' and v->>'id'='status' and scope in ('all','status')) or (v->>'type'='group' and v->>'id' like '%@g.us' and scope in ('all','group')) or (v->>'type'='channel' and v->>'id' like '%@newsletter' and scope='all'),false)) then return jsonb_build_object('error','Jenis tujuan tidak sesuai.');end if;
  if scope='all' then next_targets=data->'targets';else
   select coalesce(jsonb_agg(v),'[]'::jsonb) into next_targets from jsonb_array_elements(c.targets) v where v->>'type' is distinct from scope;
   next_targets=next_targets||(data->'targets');
  end if;
  if jsonb_array_length(next_targets)>20 or (select count(distinct v->>'id') from jsonb_array_elements(next_targets) v)<>jsonb_array_length(next_targets) then return jsonb_build_object('error','Maksimal 20 tujuan berbeda pada satu akun.');end if;
  if exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=rid and q.platform='whatsapp' and q.delivery_state in ('sending','uncertain','scheduled','publishing','cancelling') and not exists(select 1 from jsonb_array_elements(next_targets) v where v->>'id'=q.target_id)) then return jsonb_build_object('error','Ada jadwal Repliz aktif pada tujuan yang ingin dilepas. Hubungi support untuk membatalkannya terlebih dahulu.');end if;
  update hajji_ticket_private.threads_connections set targets=next_targets,updated_at=now() where registration_id=rid;return jsonb_build_object('ok',true,'targets',next_targets);
 elsif op='claim' then
  if p<>'threads' then return jsonb_build_object('error','Platform tidak sesuai.');end if;
  if c.status is distinct from 'pending' or c.expires_at<=now() or c.session_hash is distinct from sh or st is null or st!~'^[a-f0-9]{64}$' or c.state_hash is distinct from hajji_ticket_private.hash(st) then return jsonb_build_object('error','Otorisasi kedaluwarsa atau tidak valid.');end if;
  update hajji_ticket_private.threads_connections set status='processing',state_hash=null,expires_at=null,updated_at=now() where registration_id=rid;return jsonb_build_object('ok',true);
 elsif op='finish' then
  if c.status is distinct from 'processing' or c.session_hash is distinct from sh or aid is null or aid!~'^[a-f0-9]{24}$' then return jsonb_build_object('error','Koneksi tidak valid.');end if;
  update hajji_ticket_private.threads_connections set account_id=aid,username=left(data->>'username',100),status='connected',session_hash=null,provider_session=null,updated_at=now() where registration_id=rid;return jsonb_build_object('ok',true);
 elsif op='abort' then
  delete from hajji_ticket_private.threads_connections where registration_id=rid and status='processing' and session_hash=sh;return jsonb_build_object('ok',true);
 elsif op='disconnect_begin' then
  if c.status not in ('connected','disconnecting') or c.account_id is null then return jsonb_build_object('error','Akun belum terhubung.');end if;
  perform hajji_ticket_private.autojualan_member(rid,'auto-stop','{"confirm":true}'::jsonb);
  update hajji_ticket_private.threads_connections set status='disconnecting',updated_at=now() where registration_id=rid;return jsonb_build_object('account_id',c.account_id,'platform',c.platform);
 elsif op='disconnect_finish' then
  delete from hajji_ticket_private.threads_connections where registration_id=rid and status='disconnecting' and account_id=aid;return jsonb_build_object('ok',true);
 end if;return jsonb_build_object('error','Operasi tidak tersedia.');
end$$;

create or replace function hajji_ticket_private.autojualan_admin(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); cid uuid; cfg hajji_ticket_private.autojualan_settings; c hajji_ticket_private.autojualan_content; m record; target record; dayno integer; slot integer; daily integer; dates date; dur integer; td integer; wd integer; p text; nm text; selected uuid[]; member_ids text[]; n integer:=0; skip_n integer:=0; slots integer; chosen uuid[]; rendered text; code text; link text; stamp timestamptz; offs int; r jsonb; destination_kind text; times jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 select * into cfg from hajji_ticket_private.autojualan_settings where id;
 if op='save-settings' then
  update hajji_ticket_private.autojualan_settings set planner_enabled=(data->>'planner_enabled')::boolean,duration=(data->>'duration')::integer,threads_daily=(data->>'threads_daily')::integer,whatsapp_daily=(data->>'whatsapp_daily')::integer where id;
  if data ? 'auto_enabled' then update hajji_ticket_private.autojualan_settings set auto_enabled=(data->>'auto_enabled')::boolean where id;end if;
  if data ? 'threads_times' then update hajji_ticket_private.autojualan_settings set threads_times=hajji_ticket_private.autojualan_times(data->'threads_times',5),group_times=hajji_ticket_private.autojualan_times(data->'group_times',2),status_times=hajji_ticket_private.autojualan_times(data->'status_times',4) where id;end if;
 elsif op='save-content' then
  nm=trim(coalesce(data->>'title',''));destination_kind=coalesce(data->>'destination',case when data->>'platform'='threads' then 'threads' end);
  if destination_kind is null or destination_kind not in ('threads','wa_group','wa_status') then raise exception 'Pilih tab tujuan konten: Threads, Grup WA atau Status WA.';end if;
  p=case when destination_kind='threads' then 'threads' else 'whatsapp' end;
  if length(nm) not between 2 and 120 or p not in ('both','threads','whatsapp') or data->>'category' not in ('TOFU','MOFU','BOFU') or length(trim(coalesce(data->>'body',''))) not between 1 and 4000 then raise exception 'Lengkapi judul, platform, kategori dan isi konten.';end if;
  if coalesce(data->>'media_url','')<>'' and (length(data->>'media_url')>2000 or data->>'media_url' !~ '^https://[^[:space:]]+$' or coalesce(data->>'media_type','') not in ('image','video')) then raise exception 'Media harus berupa URL HTTPS publik dan jenis gambar/video.';end if;
  if coalesce(data->>'id','')='' then
   insert into hajji_ticket_private.autojualan_content(title,category,platform,destination,body,media_url,media_type) values(nm,data->>'category',p,destination_kind,trim(data->>'body'),nullif(data->>'media_url',''),case when coalesce(data->>'media_url','')<>'' then data->>'media_type' end);
  else
   update hajji_ticket_private.autojualan_content set title=nm,category=data->>'category',platform=p,destination=destination_kind,body=trim(data->>'body'),media_url=nullif(data->>'media_url',''),media_type=case when coalesce(data->>'media_url','')<>'' then data->>'media_type' end,updated_at=now() where id=(data->>'id')::uuid and not archived and (destination is null or destination=destination_kind);
   if not found then raise exception 'Konten tidak ditemukan.';end if;
  end if;
 elsif op='archive-content' then
  update hajji_ticket_private.autojualan_content set archived=true,updated_at=now() where id=(data->>'id')::uuid;
 elsif op in ('approve-campaign','pause-campaign','resume-campaign','queue') then
  cid=(data->>'id')::uuid;
  if exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=cid and auto_registration_id is not null) and op not in ('pause-campaign','queue') then raise exception 'Paket otomatis tidak dapat dikirim atau diulang secara manual.';end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,48174));
  if not exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=cid and status='draft') then raise exception 'Campaign tidak ditemukan atau diarsipkan.';end if;
  if op='approve-campaign' then
   if data->>'confirm' is distinct from 'true' or not cfg.planner_enabled then raise exception 'Konfirmasi campaign diperlukan atau planner dijeda.';end if;
   if exists(select 1 from hajji_ticket_private.autojualan_plan where campaign_id=cid and (account_snapshot is null or consent_snapshot is null)) then raise exception 'Draft lama perlu dibuat ulang.';end if;
   if not exists(select 1 from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state='draft' and schedule_at>=now()+interval '15 minutes' and schedule_at<=now()+interval '31 days') then raise exception 'Tidak ada jadwal dalam rentang pengiriman.';end if;
   update hajji_ticket_private.autojualan_campaigns set dispatch_state='approved',approved_at=now(),approved_by=u where id=cid and dispatch_state='unapproved';
   if not found then raise exception 'Campaign sudah pernah disetujui. Gunakan lanjutkan.';end if;
  elsif op='pause-campaign' then
   update hajji_ticket_private.autojualan_campaigns set dispatch_state='paused' where id=cid and dispatch_state<>'unapproved';
  elsif op='resume-campaign' then
   if not cfg.planner_enabled then raise exception 'Planner dijeda.';end if;
   if exists(select 1 from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state in ('sending','uncertain','cancelling')) then raise exception 'Ada pengiriman atau pembatalan belum pasti. Periksa Repliz terlebih dahulu.';end if;
   update hajji_ticket_private.autojualan_campaigns set dispatch_state='approved' where id=cid and dispatch_state='paused' and approved_at is not null;
   if not found then raise exception 'Campaign tidak dapat dilanjutkan.';end if;
  elsif op='queue' then
   return jsonb_build_object('state',(select dispatch_state from hajji_ticket_private.autojualan_campaigns where id=cid),
    'total',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=cid),
    'draft',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state='draft'),
    'scheduled',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state in ('scheduled','publishing','published')),
    'failed',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state='failed'),
    'uncertain',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state in ('sending','uncertain','cancelling')),
    'cancelled',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=cid and delivery_state='cancelled'),
    'ids',(select coalesce(jsonb_agg(t.id order by t.schedule_at,t.id),'[]'::jsonb) from (select id,schedule_at from hajji_ticket_private.autojualan_plan where campaign_id=cid and (case when data->>'mode'='cancel' then delivery_state='scheduled' and schedule_at>now()+interval '5 minutes' else delivery_state='draft' and account_snapshot is not null and schedule_at>=now()+interval '15 minutes' and schedule_at<=now()+interval '31 days' end) order by schedule_at,id limit 25)t));
  end if;
 elsif op='archive-campaign' then
  if exists(select 1 from hajji_ticket_private.autojualan_plan where campaign_id=(data->>'id')::uuid and delivery_state in ('sending','uncertain','scheduled','publishing','cancelling')) then raise exception 'Selesaikan atau batalkan jadwal Repliz terlebih dahulu.';end if;
  update hajji_ticket_private.autojualan_campaigns set status='archived' where id=(data->>'id')::uuid and status='draft';
 elsif op='create-campaign' then
  if not cfg.planner_enabled then raise exception 'Pembuatan draft sedang dijeda.';end if;
  nm=trim(coalesce(data->>'name',''));p=data->>'platform';dates=(data->>'start_date')::date;dur=(data->>'duration')::int;td=(data->>'threads_daily')::int;wd=(data->>'whatsapp_daily')::int;
  destination_kind=data->>'destination';
  if destination_kind is null or destination_kind not in ('threads','wa_group','wa_status') then raise exception 'Tujuan campaign tidak valid.';end if;
  if destination_kind<>'legacy' then
   p=case when destination_kind='threads' then 'threads' else 'whatsapp' end;
   times=hajji_ticket_private.autojualan_times(data->'daily_times',case when destination_kind='threads' then 5 when destination_kind='wa_group' then 2 else 4 end);
   td=case when destination_kind='threads' then jsonb_array_length(times) else 1 end;wd=case when destination_kind='wa_group' then jsonb_array_length(times) else 1 end;
  end if;
  if length(nm) not between 2 and 120 or p not in ('both','threads','whatsapp') or dates<=(now() at time zone 'Asia/Jakarta')::date or dates>(now() at time zone 'Asia/Jakarta')::date+90 or dur not between 1 and 30 or td not between 1 and 5 or wd not between 1 and 2 then raise exception 'Atur jadwal mulai besok, maksimal 30 hari dan frekuensi valid.';end if;
  if jsonb_typeof(data->'content_ids') is distinct from 'array' or jsonb_array_length(data->'content_ids') not between 1 and 300 then raise exception 'Pilih 1–300 materi.';end if;
  select array_agg(distinct v::uuid) into selected from jsonb_array_elements_text(data->'content_ids') v;
  if exists(select 1 from unnest(selected) x where not exists(select 1 from hajji_ticket_private.autojualan_content b where b.id=x and not b.archived and b.destination=destination_kind)) then raise exception 'Materi tidak ditemukan, diarsipkan, atau berasal dari tab tujuan lain.';end if;
  if data ? 'member_ids' then
   if jsonb_typeof(data->'member_ids') is distinct from 'array' or jsonb_array_length(data->'member_ids') not between 1 and 200 then raise exception 'Pilih 1–200 member.';end if;
   select array_agg(distinct v) into member_ids from jsonb_array_elements_text(data->'member_ids') v;
  end if;
  insert into hajji_ticket_private.autojualan_campaigns(name,platform,start_date,duration,threads_daily,whatsapp_daily,actor,destination,daily_times) values(nm,p,dates,dur,td,wd,u,destination_kind,times) returning id into cid;
  for m in select x.registration_id,x.platform,x.targets,x.account_id,x.consent_at,r.name,a.code as affiliate_code,a.coupon_code,a.parent_coupon_code from hajji_ticket_private.threads_connections x join hajji_ticket_private.registrations r on r.id=x.registration_id join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where x.status='connected' and x.account_id is not null and r.status='approved' and not r.access_suspended and a.active and a.approved_at is not null and (p='both' or x.platform=p) and (member_ids is null or r.id=any(member_ids)) and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled) order by r.id loop
   perform pg_advisory_xact_lock(pg_catalog.hashtextextended(m.registration_id,48172));
   if exists(select 1 from hajji_ticket_private.autojualan_campaigns where auto_registration_id=m.registration_id and start_date+duration>dates and dispatch_state='approved') then skip_n=skip_n+1;continue;end if;
   daily=case when destination_kind<>'legacy' then jsonb_array_length(times) when m.platform='threads' then td else wd end;
   if destination_kind='wa_group' and not exists(select 1 from jsonb_array_elements(m.targets) v where v->>'type'='group' and v->>'id' like '%@g.us') then skip_n=skip_n+1;continue;end if;
   if destination_kind='wa_status' and not exists(select 1 from jsonb_array_elements(m.targets) v where v->>'id'='status' and v->>'type'='status') then skip_n=skip_n+1;continue;end if;
   select array_agg(b.id order by b.created_at,b.id) into chosen from hajji_ticket_private.autojualan_content b where b.id=any(selected) and not b.archived and b.platform=m.platform and b.destination=destination_kind;
   if coalesce(array_length(chosen,1),0)=0 then skip_n=skip_n+1;continue;end if;
   if array_length(chosen,1)<dur*daily then raise exception 'Materi % belum cukup: perlu % materi unik agar tidak mengulang konten dalam campaign.',m.platform,dur*daily;end if;
   if m.platform='whatsapp' and jsonb_array_length(m.targets)=0 then skip_n=skip_n+1;continue;end if;
   code=coalesce(m.coupon_code,m.affiliate_code,m.registration_id);
   link=case when m.affiliate_code is null or m.affiliate_code like 'HJ-%' then 'https://hajji.digital/index.html?ref='||m.registration_id else 'https://hajji.digital/'||lower(m.affiliate_code) end;
   for target in select v->>'id' as id,v->>'name' as name from jsonb_array_elements(case when m.platform='threads' then '[{"id":"feed","name":"Threads Feed"}]'::jsonb else m.targets end) v where (m.platform='threads' and v->>'id'='feed') or (m.platform='whatsapp' and ((destination_kind in ('legacy','wa_status') and v->>'id'='status' and v->>'type'='status') or (destination_kind in ('legacy','wa_group') and v->>'type'='group' and v->>'id' like '%@g.us') or (destination_kind='legacy' and v->>'type'='channel' and v->>'id' like '%@newsletter'))) loop
    for dayno in 0..dur-1 loop
     for slot in 1..daily loop
      select * into c from hajji_ticket_private.autojualan_content where id=chosen[dayno*daily+slot];
      rendered=replace(replace(replace(c.body,'{{NAMA_MEMBER}}',m.name),'{{KODE_KUPON}}',code),'{{LINK_AFFILIATE}}',link);
      if m.platform='threads' and length(rendered)>500 then raise exception 'Konten Threads "%" melebihi 500 karakter setelah personalisasi.',c.title;end if;
      stamp=((dates+dayno)+case when destination_kind<>'legacy' then (times->>(slot-1))::time when m.platform='threads' then (array['06:00'::time,'10:00'::time,'12:00'::time,'15:00'::time,'20:00'::time])[slot] else (array['08:00'::time,'19:00'::time])[slot] end) at time zone 'Asia/Jakarta';
      n=n+1;if n>3000 then raise exception 'Maksimal 3.000 draft per campaign. Kurangi jumlah member, tujuan, atau durasi.';end if;
      insert into hajji_ticket_private.autojualan_plan(campaign_id,registration_id,member_name,platform,target_id,target_name,content_title,body,media_url,media_type,schedule_at,account_snapshot,consent_snapshot,coupon_snapshot,parent_snapshot,link_snapshot) values(cid,m.registration_id,m.name,m.platform,target.id,left(coalesce(target.name,target.id),150),c.title,rendered,c.media_url,c.media_type,stamp,m.account_id,m.consent_at,code,m.parent_coupon_code,link);
     end loop;
    end loop;
   end loop;
  end loop;
  if n=0 then raise exception 'Tidak ada akun yang memenuhi syarat. Periksa koneksi, kupon induk dan tujuan WA.';end if;
  return jsonb_build_object('created',n,'campaign_id',cid,'skipped',skip_n);
 elsif op='plan' then
  offs=greatest(0,least(3000,coalesce((data->>'offset')::int,0)));
  return jsonb_build_object('total',(select count(*) from hajji_ticket_private.autojualan_plan where campaign_id=(data->>'id')::uuid),'rows',(select coalesce(jsonb_agg(to_jsonb(t) order by t.schedule_at,t.id),'[]'::jsonb) from (select id,member_name,platform,target_id,target_name,content_title,body,media_url,media_type,schedule_at,delivery_state,delivery_note,repliz_id,(account_snapshot is not null) as can_submit from hajji_ticket_private.autojualan_plan where campaign_id=(data->>'id')::uuid order by schedule_at,id limit 30 offset offs)t));
 elsif op<>'get' then raise exception 'Operasi tidak tersedia.';end if;
 return jsonb_build_object(
 'settings',(select to_jsonb(s)-'id' from hajji_ticket_private.autojualan_settings s where id),
 'members',(select coalesce(jsonb_agg(to_jsonb(t) order by t.name),'[]'::jsonb) from (select r.id,r.name,x.platform,coalesce(x.status,'none') status,x.username,x.consent_at,x.updated_at,coalesce(x.targets,'[]'::jsonb) targets,coalesce(a.coupon_code,a.code,r.id) coupon_code,a.parent_coupon_code,coalesce(a.active and a.approved_at is not null and pc.enabled and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled),false) coupon_active,coalesce(x.status='connected' and x.account_id is not null,false) connected,(select count(*) from hajji_ticket_private.registrations b where b.referrer_id=r.id and b.status='approved') sales from hajji_ticket_private.registrations r left join hajji_ticket_private.threads_connections x on x.registration_id=r.id left join hajji_ticket_private.affiliate_members a on a.registration_id=r.id left join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code where r.status='approved' and not r.access_suspended)t),
 'contents',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at desc),'[]'::jsonb) from hajji_ticket_private.autojualan_content b where not archived),
 'campaigns',(select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]'::jsonb) from (select a.id,a.name,a.platform,a.destination,a.daily_times,a.start_date,a.duration,a.status,a.dispatch_state,a.approved_at,a.created_at,(a.auto_registration_id is not null) as automatic,(select count(*) from hajji_ticket_private.autojualan_plan b where b.campaign_id=a.id) drafts from hajji_ticket_private.autojualan_campaigns a order by a.created_at desc limit 100)t));
end $$;



create or replace function public.hajji_autojualan_bridge(k text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); p hajji_ticket_private.autojualan_plan; c hajji_ticket_private.threads_connections; n text:=data->>'nonce'; x text:=data->>'state'; sid text:=data->>'schedule_id'; current_code text; current_parent text; current_link text; dest jsonb;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and raw_app_meta_data->>'manasik_superadmin'='true') or k is null or length(k)<>64 or not exists(select 1 from hajji_ticket_private.settings where id and gateway_hash<>'' and gateway_hash=hajji_ticket_private.hash(k)) then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 select * into p from hajji_ticket_private.autojualan_plan where id=(data->>'id')::uuid;
 if not found then raise exception 'Draft tidak ditemukan.';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
 select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
 if op='claim' then
  if exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id and auto_registration_id is not null) or exists(select 1 from hajji_ticket_private.autojualan_campaigns where auto_registration_id=p.registration_id and dispatch_state='approved' and start_date+duration>(p.schedule_at at time zone 'Asia/Jakarta')::date) then raise exception 'Paket otomatis dikelola worker, bukan antrean manual.';end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p.campaign_id::text,48174));
  if data->>'confirm' is distinct from 'true' or n is null or n!~'^[a-f0-9]{64}$' or p.delivery_state<>'draft' then raise exception 'Draft sudah diproses atau belum disetujui.';end if;
  if p.account_snapshot is null or p.consent_snapshot is null or p.schedule_at<now()+interval '15 minutes' or p.schedule_at>now()+(case when data->>'batch'='true' then interval '31 days' else interval '48 hours' end) then raise exception 'Jadwal terlalu dekat, terlalu jauh, atau draft lama.';end if;
  if not exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id and status='draft') or not exists(select 1 from hajji_ticket_private.autojualan_settings where id and planner_enabled) then raise exception 'Campaign dijeda atau diarsipkan.';end if;
  if data->>'batch'='true' and not exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id and dispatch_state='approved' and approved_at is not null) then raise exception 'Campaign belum disetujui atau sedang dijeda.';end if;
  if data->>'batch'='true' and exists(select 1 from hajji_ticket_private.autojualan_plan where campaign_id=p.campaign_id and delivery_state in ('sending','uncertain','cancelling')) then raise exception 'Ada jadwal sedang diproses atau belum pasti. Jangan kirim ulang.';end if;
  if data->>'batch' is distinct from 'true' and exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id and dispatch_state<>'unapproved') then raise exception 'Gunakan antrean campaign.';end if;
  select * into c from hajji_ticket_private.threads_connections where registration_id=p.registration_id;
  if c.status is distinct from 'connected' or c.platform is distinct from p.platform or c.account_id is distinct from p.account_snapshot or c.consent_at is distinct from p.consent_snapshot or c.account_id!~'^[a-f0-9]{24}$' then raise exception 'Koneksi atau persetujuan berubah. Buat draft baru.';end if;
  select coalesce(a.coupon_code,a.code,r.id),a.parent_coupon_code,case when a.code is null or a.code like 'HJ-%' then 'https://hajji.digital/index.html?ref='||r.id else 'https://hajji.digital/'||lower(a.code) end into current_code,current_parent,current_link from hajji_ticket_private.registrations r join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where r.id=p.registration_id and r.status='approved' and not r.access_suspended and a.active and a.approved_at is not null and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled);
  if not found or current_code is distinct from p.coupon_snapshot or current_parent is distinct from p.parent_snapshot or current_link is distinct from p.link_snapshot then raise exception 'Kupon atau akses affiliate berubah. Buat draft baru.';end if;
  if p.platform='whatsapp' then
   select v into dest from jsonb_array_elements(c.targets) v where v->>'id'=p.target_id and ((v->>'id'='status' and v->>'type'='status') or (v->>'type'='group' and v->>'id' like '%@g.us') or (v->>'type'='channel' and v->>'id' like '%@newsletter'));
   if dest is null then raise exception 'Tujuan WA tidak lagi disetujui.';end if;
  elsif p.target_id<>'feed' then raise exception 'Tujuan Threads tidak valid.';end if;
  if exists(select 1 from hajji_ticket_private.autojualan_plan q where q.account_snapshot=p.account_snapshot and q.target_id=p.target_id and q.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and q.body=p.body and (q.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date) then raise exception 'Materi yang sama sudah diproses untuk tujuan dan hari ini.';end if;
  if (select count(*) from hajji_ticket_private.autojualan_plan q where q.account_snapshot=p.account_snapshot and q.target_id=p.target_id and q.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (q.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date)>=(case when p.platform='whatsapp' and p.target_id='status' then 4 when p.platform='whatsapp' then 2 else 5 end) then raise exception 'Batas publikasi harian tercapai.';end if;
  update hajji_ticket_private.autojualan_plan set delivery_state='sending',bridge_nonce=n,delivery_updated_at=now(),delivery_note=null where id=p.id;
  return jsonb_build_object('account_id',c.account_id,'platform',p.platform,'target',dest,'target_id',p.target_id,'body',p.body,'media_url',p.media_url,'media_type',p.media_type,'schedule_at',p.schedule_at);
 elsif op='finish' then
  if p.delivery_state<>'sending' or n is null or p.bridge_nonce is distinct from n or x not in ('scheduled','uncertain','failed') or (x='scheduled' and (sid is null or sid!~'^[a-f0-9]{24}$')) then raise exception 'Status pengiriman tidak valid.';end if;
  update hajji_ticket_private.autojualan_plan set delivery_state=x,repliz_id=case when x='scheduled' then sid else null end,delivery_note=left(data->>'note',300),bridge_nonce=null,delivery_updated_at=now() where id=p.id;
 elsif op='lookup' then
  if p.repliz_id is null then raise exception 'Belum memiliki ID jadwal Repliz.';end if;
  return jsonb_build_object('schedule_id',p.repliz_id,'account_id',p.account_snapshot,'state',p.delivery_state,'schedule_at',p.schedule_at);
 elsif op='sync' then
  if p.repliz_id is null or p.repliz_id is distinct from sid or p.delivery_state in ('cancelled','cancelling','published') or x not in ('scheduled','publishing','published','failed') then raise exception 'Status sinkronisasi tidak valid.';end if;
  update hajji_ticket_private.autojualan_plan set delivery_state=x,delivery_note=left(data->>'note',300),delivery_updated_at=now() where id=p.id;
 elsif op='cancel-claim' then
  if data->>'batch'='true' and not exists(select 1 from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id and dispatch_state='paused') then raise exception 'Jeda campaign sebelum pembatalan massal.';end if;
  if data->>'confirm' is distinct from 'true' or p.delivery_state<>'scheduled' or p.repliz_id is null or p.schedule_at<now()+interval '5 minutes' or n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Jadwal tidak dapat dibatalkan melalui pilot ini.';end if;
  update hajji_ticket_private.autojualan_plan set delivery_state='cancelling',bridge_nonce=n,delivery_updated_at=now() where id=p.id;
  return jsonb_build_object('schedule_id',p.repliz_id,'account_id',p.account_snapshot,'schedule_at',p.schedule_at);
 elsif op='cancel-finish' then
  if p.delivery_state<>'cancelling' or n is null or p.bridge_nonce is distinct from n or x not in ('cancelled','scheduled','uncertain') then raise exception 'Status pembatalan tidak valid.';end if;
  update hajji_ticket_private.autojualan_plan set delivery_state=x,delivery_note=left(data->>'note',300),bridge_nonce=null,delivery_updated_at=now() where id=p.id;
 else raise exception 'Operasi tidak tersedia.';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.hajji_autojualan_bridge(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.hajji_autojualan_bridge(text,text,jsonb) to authenticated;

notify pgrst,'reload schema';
