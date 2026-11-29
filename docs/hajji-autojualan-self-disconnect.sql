alter table hajji_ticket_private.threads_connections add column disconnect_requested_at timestamptz,add column disconnect_retry_at timestamptz,add column disconnect_nonce text,add column disconnect_note text;
alter table hajji_ticket_private.autojualan_campaigns add column auto_closed_at timestamptz;
drop index hajji_ticket_private.autojualan_one_package_per_target;
create unique index autojualan_one_package_per_target on hajji_ticket_private.autojualan_campaigns(auto_registration_id,auto_target_id) where auto_registration_id is not null and auto_closed_at is null;
CREATE OR REPLACE FUNCTION hajji_ticket_private.threads_gateway(k text, op text, secret text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 -- A pending connection has not yet called the provider's connect endpoint.
 -- Cancel only unclaimed sessions; processing/connected accounts are never reset.
 if c.status='pending' and c.account_id is null and c.provider_identity is null and
    c.expires_at<=now()-(case when c.platform='whatsapp' and c.provider_session is not null then interval '15 minutes' else interval '0 seconds' end) and
    not exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=rid and q.delivery_state in ('draft','sending','uncertain','scheduled','publishing','cancelling')) then
  delete from hajji_ticket_private.threads_connections where registration_id=rid;
  c:=null;
 end if;
 if op='cancel-pending' then
  if data->>'confirm' is distinct from 'true' then return jsonb_build_object('error','Konfirmasi diperlukan.');end if;
  if c.registration_id is null then return jsonb_build_object('ok',true,'status','none');end if;
  if c.platform is distinct from p or c.status is distinct from 'pending' or c.account_id is not null or c.provider_identity is not null or exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=rid and q.delivery_state in ('draft','sending','uncertain','scheduled','publishing','cancelling')) then return jsonb_build_object('error','Koneksi sudah diproses atau masih memiliki jadwal aktif. Muat ulang status.');end if;
  delete from hajji_ticket_private.threads_connections where registration_id=rid;
  return jsonb_build_object('ok',true,'status','none');
 end if;
 if op='status' then return jsonb_build_object('status',case when c.status='pending' and c.platform='threads' and c.expires_at<=now() then 'none' else coalesce(c.status,'none') end,'platform',case when c.status='pending' and c.platform='threads' and c.expires_at<=now() then null else c.platform end,'account_id',c.account_id,'username',c.username,'targets',coalesce(c.targets,'[]'::jsonb),'disconnect_requested',c.disconnect_requested_at is not null,'disconnect_note',c.disconnect_note,'resumable',coalesce(c.session_hash=sh,false),'cancellable',coalesce(c.status='pending' and c.account_id is null and c.provider_identity is null,false));end if;
 if p not in ('threads','whatsapp') then return jsonb_build_object('error','Platform tidak valid.');end if;
 if op not in ('start','wa_get') and c.platform is distinct from p then return jsonb_build_object('error','Platform lain sedang dipilih.');end if;
 if op='start' then
  if st is null or st!~'^[a-f0-9]{64}$' or data->>'consent' is distinct from 'true' then return jsonb_build_object('error','Persetujuan diperlukan.');end if;
  if c.account_id is not null or c.status in ('connected','processing','disconnecting') or (c.status='pending' and (c.expires_at>now() or c.platform='whatsapp' and c.provider_session is not null)) then return jsonb_build_object('error','Akun sudah terhubung atau sedang diproses.');end if;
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
  if c.registration_id is null then return jsonb_build_object('expired',true,'status','none');end if;
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.provider_session is null then return jsonb_build_object('error','Buka sesi QR dari perangkat yang memulainya.');end if;
  return jsonb_build_object('token',c.provider_session,'expired',c.expires_at<=now(),'scan_grace',c.expires_at>now()-interval '15 minutes');
 elsif op='wa_expire' then
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.provider_session is distinct from tok then return jsonb_build_object('error','Sesi QR tidak valid.');end if;
  delete from hajji_ticket_private.threads_connections where registration_id=rid;return jsonb_build_object('ok',true);
 elsif op='wa_claim' then
  if p<>'whatsapp' or c.status is distinct from 'pending' or c.session_hash is distinct from sh or c.provider_session is distinct from tok or c.expires_at is null or c.expires_at<=now()-interval '15 minutes' or ident is null or ident!~'^[0-9]{5,20}@(s[.]whatsapp[.]net|lid)$' then return jsonb_build_object('error','Sesi QR kedaluwarsa atau tidak valid.');end if;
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
  if data->>'confirm_remove' is distinct from 'true' then return jsonb_build_object('error','Konfirmasi penghapusan koneksi dan data terkait di Repliz diperlukan.');end if;
  update hajji_ticket_private.threads_connections set status='disconnecting',disconnect_requested_at=coalesce(disconnect_requested_at,now()),disconnect_note='Pencabutan diminta. Menunggu verifikasi Repliz.',updated_at=now() where registration_id=rid;
  perform hajji_ticket_private.autojualan_member(rid,'auto-stop','{"confirm":true}'::jsonb);
  update hajji_ticket_private.autojualan_plan set delivery_state='cancelled',delivery_note='Izin dicabut sebelum dikirim.',delivery_updated_at=now() where registration_id=rid and delivery_state='draft';
  perform hajji_ticket_private.autojualan_wake();
  return jsonb_build_object('ok',true,'status','disconnecting');
 elsif op='disconnect_finish' then
  return jsonb_build_object('error','Pelepasan akun diverifikasi oleh worker.');
 end if;return jsonb_build_object('error','Operasi tidak tersedia.');
end$function$
;

CREATE OR REPLACE FUNCTION hajji_ticket_private.autojualan_member(rid text, op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m record; t record; b record; cfg hajji_ticket_private.autojualan_settings; dest text; slots jsonb; cid uuid; d date:=(now() at time zone 'Asia/Jakarta')::date+1; n int; ix int; rendered text; stamp timestamptz; total int:=0; actual int; expected int; targets jsonb; sig text; prefix text;
begin
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
 select * into cfg from hajji_ticket_private.autojualan_settings where id;
 if op='auto-status' then
  return jsonb_build_object('enabled',hajji_ticket_private.autojualan_allowed(rid),'pilot',not cfg.auto_enabled and cfg.pilot_registration_id=rid,'packages',coalesce((select jsonb_agg(to_jsonb(z) order by z.start_date,z.target_id) from (select c.id,c.auto_target_id target_id,c.destination,c.dispatch_state,c.start_date,c.duration,count(p.id) total,count(p.id) filter(where p.delivery_state in ('scheduled','publishing','published')) accepted,count(p.id) filter(where p.delivery_state='published') published,count(p.id) filter(where p.delivery_state='draft') queued,count(p.id) filter(where p.delivery_state in ('failed','uncertain','sending','cancelling')) issues,count(p.id) filter(where p.delivery_state='cancelled') cancelled from hajji_ticket_private.autojualan_campaigns c left join hajji_ticket_private.autojualan_plan p on p.campaign_id=c.id where c.auto_registration_id=rid and c.auto_closed_at is null group by c.id)z),'[]'::jsonb));
 elsif op='auto-stop' then
  if data->>'confirm' is distinct from 'true' then raise exception 'Konfirmasi penghentian diperlukan.';end if;
  update hajji_ticket_private.autojualan_campaigns set dispatch_state='paused' where auto_registration_id=rid;
  update hajji_ticket_private.autojualan_plan p set delivery_state='cancelled',delivery_note='Izin otomatis dicabut sebelum dikirim.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns c where c.id=p.campaign_id and c.auto_registration_id=rid and p.delivery_state='draft';
  perform hajji_ticket_private.autojualan_wake();
  return jsonb_build_object('ok',true);
 elsif op<>'auto-activate' then raise exception 'Operasi otomatis tidak dikenal.';end if;
 if not hajji_ticket_private.autojualan_allowed(rid) then raise exception 'AUTOJUALAN otomatis belum diaktifkan oleh admin.';end if;
 if data->>'consent' is distinct from 'true' then raise exception 'Persetujuan publikasi 30 hari diperlukan.';end if;
 select x.*,r.name,coalesce(a.coupon_code,a.code,r.id) coupon,a.parent_coupon_code,case when a.code is null or a.code like 'HJ-%' then 'https://hajji.digital/index.html?ref='||r.id else 'https://hajji.digital/'||lower(a.code) end link into m from hajji_ticket_private.threads_connections x join hajji_ticket_private.registrations r on r.id=x.registration_id join hajji_ticket_private.affiliate_members a on a.registration_id=r.id join hajji_ticket_private.promo_coupons pc on pc.code=a.parent_coupon_code and pc.enabled where x.registration_id=rid and x.status='connected' and x.account_id~'^[a-f0-9]{24}$' and x.consent_at is not null and r.status='approved' and not r.access_suspended and a.active and a.approved_at is not null and exists(select 1 from hajji_ticket_private.referral_settings where id and enabled);
 if not found then raise exception 'Koneksi atau kupon affiliate belum siap.';end if;
 if exists(select 1 from hajji_ticket_private.autojualan_campaigns where auto_registration_id=rid and auto_closed_at is null) then return jsonb_build_object('ok',true,'already',true);end if;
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
end $function$
;

CREATE OR REPLACE FUNCTION public.hajji_autojualan_worker(k text, op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p hajji_ticket_private.autojualan_plan; c hajji_ticket_private.autojualan_campaigns; t text:=data->>'ticket'; n text:=data->>'nonce'; x text:=data->>'state'; sid text:=data->>'schedule_id'; kind text; conn hajji_ticket_private.threads_connections; rid text;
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
 elsif op='disconnect-result' then
  rid=data->>'registration_id';
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
  select * into conn from hajji_ticket_private.threads_connections where registration_id=rid for update;
  if conn.status is distinct from 'disconnecting' or conn.disconnect_requested_at is null or conn.account_id is distinct from data->>'account_id' or n is null or conn.disconnect_nonce is distinct from n then raise exception 'Invalid disconnect claim';end if;
  if data->>'removed'='true' then
   -- The provider confirms the account no longer exists. Preserve known published history.
   update hajji_ticket_private.autojualan_plan q set delivery_state=case when q.delivery_state in ('publishing','uncertain','sending','cancelling') and q.schedule_at<=now() then 'uncertain' else 'cancelled' end,delivery_note='Akun dihapus dari Repliz; status publikasi yang sudah berjalan mungkin belum diketahui.',bridge_nonce=null,delivery_updated_at=now()
   where q.registration_id=rid and q.account_snapshot=conn.account_id and q.delivery_state in ('draft','scheduled','publishing','uncertain','sending','cancelling');
   update hajji_ticket_private.autojualan_campaigns set dispatch_state='paused',auto_closed_at=now() where auto_registration_id=rid and auto_closed_at is null;
   delete from hajji_ticket_private.threads_connections where registration_id=rid and account_id=conn.account_id and disconnect_nonce=n;
  else
   update hajji_ticket_private.threads_connections set disconnect_nonce=null,disconnect_retry_at=now()+interval '5 minutes',disconnect_note=left(coalesce(data->>'note','Repliz belum mengonfirmasi pencabutan.'),200) where registration_id=rid;
  end if;
  return jsonb_build_object('ok',true);
 elsif op='next' then
  -- Do not remove an account while a schedule API write may still be in flight.
  select a.* into conn from hajji_ticket_private.threads_connections a where a.status='disconnecting' and a.disconnect_requested_at is not null and coalesce(a.disconnect_retry_at,'epoch')<=now() and a.account_id~'^[a-f0-9]{24}$' and not exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=a.registration_id and q.delivery_state in ('sending','cancelling') and coalesce(q.delivery_updated_at,now())>now()-interval '5 minutes') order by a.disconnect_requested_at limit 1;
  if found then
   perform pg_advisory_xact_lock(pg_catalog.hashtextextended(conn.registration_id,48172));
   select * into conn from hajji_ticket_private.threads_connections where registration_id=conn.registration_id for update;
   if conn.status='disconnecting' and conn.disconnect_requested_at is not null and coalesce(conn.disconnect_retry_at,'epoch')<=now() and not exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=conn.registration_id and q.delivery_state in ('sending','cancelling') and coalesce(q.delivery_updated_at,now())>now()-interval '5 minutes') then
    if n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Nonce invalid';end if;
    update hajji_ticket_private.threads_connections set disconnect_nonce=n,disconnect_retry_at=now()+interval '2 minutes' where registration_id=conn.registration_id;
    return jsonb_build_object('kind','disconnect','registration_id',conn.registration_id,'account_id',conn.account_id,'platform',conn.platform);
   end if;
  end if;
  update hajji_ticket_private.autojualan_plan q set delivery_state='uncertain',delivery_note='Worker terputus; periksa Repliz, jangan kirim ulang.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and q.delivery_state in ('sending','cancelling') and q.delivery_updated_at<now()-interval '2 minutes';
  update hajji_ticket_private.autojualan_campaigns a set dispatch_state='paused' where a.auto_registration_id is not null and a.dispatch_state='approved' and (not hajji_ticket_private.autojualan_allowed(a.auto_registration_id) or exists(select 1 from hajji_ticket_private.autojualan_plan q where q.campaign_id=a.id and q.delivery_state in ('draft','scheduled','sending','publishing') and not hajji_ticket_private.autojualan_live(q)));
  update hajji_ticket_private.autojualan_plan q set delivery_state='cancelled',delivery_note='Paket dihentikan sebelum pengiriman.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and a.dispatch_state='paused' and q.delivery_state='draft';
  update hajji_ticket_private.autojualan_plan q set delivery_state='failed',delivery_note='Waktu jadwal lewat sebelum pengiriman.',delivery_updated_at=now() from hajji_ticket_private.autojualan_campaigns a where a.id=q.campaign_id and a.auto_registration_id is not null and q.delivery_state='draft' and q.schedule_at<now()+interval '15 minutes';
  select q.* into p from hajji_ticket_private.autojualan_plan q join hajji_ticket_private.autojualan_campaigns a on a.id=q.campaign_id where a.auto_registration_id is not null and ((a.dispatch_state='paused' and q.delivery_state='scheduled' and q.repliz_id is not null) or (q.delivery_state in ('scheduled','publishing') and q.schedule_at<now() and q.repliz_id is not null and coalesce(q.delivery_updated_at,'epoch')<now()-interval '5 minutes') or (a.dispatch_state='approved' and q.delivery_state='draft' and q.schedule_at between now()+interval '15 minutes' and now()+interval '31 days' and not exists(select 1 from hajji_ticket_private.autojualan_plan z where z.campaign_id=a.id and z.delivery_state in ('uncertain','sending','cancelling','failed') and z.schedule_at>now()))) order by case when a.dispatch_state='paused' and q.delivery_state='scheduled' then 0 when q.delivery_state='draft' then 1 else 2 end,q.schedule_at,q.id limit 1;
  if not found then return jsonb_build_object('empty',true);end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
  select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
  select * into c from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id for update;
  if c.dispatch_state='paused' and p.delivery_state='scheduled' then kind='cancel';
  elsif p.delivery_state in ('scheduled','publishing') and p.schedule_at<now() then kind='sync';
  elsif c.dispatch_state='approved' and p.delivery_state='draft' and hajji_ticket_private.autojualan_live(p) and hajji_ticket_private.autojualan_allowed(p.registration_id) then kind='submit';
  else return jsonb_build_object('empty',true);end if;
  if n is null or n!~'^[a-f0-9]{64}$' then raise exception 'Nonce invalid';end if;
  if kind='submit' then
   if exists(select 1 from hajji_ticket_private.autojualan_plan z where z.id<>p.id and z.account_snapshot=p.account_snapshot and z.target_id=p.target_id and z.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (z.schedule_at=p.schedule_at or (z.body=p.body and (z.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date))) or (select count(*) from hajji_ticket_private.autojualan_plan z where z.id<>p.id and z.account_snapshot=p.account_snapshot and z.target_id=p.target_id and z.delivery_state in ('sending','uncertain','scheduled','publishing','published','cancelling') and (z.schedule_at at time zone 'Asia/Jakarta')::date=(p.schedule_at at time zone 'Asia/Jakarta')::date)>=(case when p.platform='threads' then 5 when p.target_id='status' then 4 else 2 end) then update hajji_ticket_private.autojualan_plan set delivery_state='failed',delivery_note='Konflik jadwal / batas harian.',delivery_updated_at=now() where id=p.id;return jsonb_build_object('empty',true);end if;
  end if;
  update hajji_ticket_private.autojualan_plan set delivery_state=case kind when 'submit' then 'sending' when 'cancel' then 'cancelling' else delivery_state end,bridge_nonce=n,delivery_updated_at=now() where id=p.id;
  return jsonb_build_object('id',p.id,'kind',kind,'account_id',p.account_snapshot,'platform',p.platform,'target_id',p.target_id,'target_name',p.target_name,'schedule_at',p.schedule_at,'body',p.body,'media_url',p.media_url,'media_type',p.media_type,'schedule_id',p.repliz_id,'first_for_target',not exists(select 1 from hajji_ticket_private.autojualan_plan z where z.campaign_id=p.campaign_id and z.delivery_state in ('scheduled','publishing','published')));
 end if;
 select * into p from hajji_ticket_private.autojualan_plan where id=(data->>'id')::uuid;
 if not found then raise exception 'Schedule not found';end if;
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p.registration_id,48172));
 select * into p from hajji_ticket_private.autojualan_plan where id=p.id for update;
 select * into c from hajji_ticket_private.autojualan_campaigns where id=p.campaign_id;
 if c.auto_registration_id is null or n is null or p.bridge_nonce is distinct from n then raise exception 'Invalid worker claim';end if;
 if op='verify' then return jsonb_build_object('ok',p.delivery_state='sending' and c.dispatch_state='approved' and hajji_ticket_private.autojualan_live(p) and hajji_ticket_private.autojualan_allowed(p.registration_id));end if;
 if op<>'finish' or x is null then raise exception 'Invalid worker action';end if;
 if p.delivery_state='sending' and (x not in ('scheduled','failed','uncertain','cancelled') or (x='scheduled' and (sid is null or sid!~'^[a-f0-9]{24}$'))) then raise exception 'Invalid submission result';end if;
 if p.delivery_state='cancelling' and x not in ('cancelled','uncertain','publishing','published','failed') then raise exception 'Invalid cancellation result';end if;
 if p.delivery_state in ('scheduled','publishing') and x not in ('scheduled','publishing','published','failed','uncertain') then raise exception 'Invalid sync result';end if;
 if p.delivery_state not in ('sending','cancelling','scheduled','publishing') then raise exception 'Invalid delivery state';end if;
 update hajji_ticket_private.autojualan_plan set delivery_state=x,repliz_id=case when p.delivery_state='sending' and x in ('scheduled','uncertain') and sid~'^[a-f0-9]{24}$' then sid else repliz_id end,delivery_note=left(data->>'note',300),bridge_nonce=null,delivery_updated_at=now() where id=p.id;
 return jsonb_build_object('ok',true);
end $function$
;

CREATE OR REPLACE FUNCTION hajji_ticket_private.autojualan_wake()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 if not exists(select 1 from hajji_ticket_private.threads_connections x where x.status='disconnecting' and x.disconnect_requested_at is not null and coalesce(x.disconnect_retry_at,'epoch')<=now()) and not exists(select 1 from hajji_ticket_private.autojualan_plan p join hajji_ticket_private.autojualan_campaigns c on c.id=p.campaign_id where c.auto_registration_id is not null and p.delivery_state in ('draft','sending','cancelling','scheduled','publishing') and (p.delivery_state<>'scheduled' or p.schedule_at<=now() or c.dispatch_state='paused' or not hajji_ticket_private.autojualan_live(p) or not hajji_ticket_private.autojualan_allowed(p.registration_id))) then return;end if;
 update hajji_ticket_private.autojualan_worker_lease set token_hash=hajji_ticket_private.hash(t),expires_at=now()+interval '65 seconds',opened=false where id and (expires_at is null or expires_at<now());
 if not found then return;end if;
 perform net.http_post(url:='https://hajji.digital/api/threads?action=auto-worker',body:=jsonb_build_object('ticket',t),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=45000);
end $function$
;
notify pgrst,'reload schema';
