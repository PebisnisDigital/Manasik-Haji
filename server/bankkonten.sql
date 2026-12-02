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
 if op='bank-content' then
  return (with member as (select r.name,case when a.active and a.approved_at is not null and a.code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.code not like 'HJ-%' then 'https://hajji.digital/'||lower(a.code) end link,case when a.active and a.approved_at is not null and a.coupon_code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.coupon_code not like 'HJ-%' then a.coupon_code end coupon from hajji_ticket_private.registrations r left join hajji_ticket_private.affiliate_members a on a.registration_id=r.id where r.id=rid), bank as (select c.id,c.title,c.category,c.destination,c.body,c.media_url,c.media_type from hajji_ticket_private.autojualan_content c where not c.archived and c.destination in ('threads','wa_status','wa_group') and not (lower(trim(c.title))='tes' and lower(trim(c.body))='test'))
  select jsonb_build_object('affiliate_link',m.link,'member_key',rid,'contents',coalesce((select jsonb_agg(to_jsonb(z) order by z.destination,z.title,z.id) from (select b.id,b.title,b.category,b.destination,replace(replace(replace(b.body,'{{NAMA_MEMBER}}',m.name),'{{KODE_KUPON}}',coalesce(m.coupon,'{{KODE_KUPON}}')),'{{LINK_AFFILIATE}}',coalesce(m.link,'{{LINK_AFFILIATE}}')) body,b.media_url,b.media_type from bank b) z),'[]'::jsonb)) from member m);
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
 select * into c from hajji_ticket_private.threads_connections where registration_id=rid;
 if op='capacity-wait' then
  if p not in ('threads','whatsapp') or c.account_id is not null or c.status in ('connected','disconnecting') then return jsonb_build_object('queued',false);end if;
  insert into hajji_ticket_private.autojualan_capacity_waitlist(registration_id,platform) values(rid,p)
  on conflict(registration_id) do update set platform=excluded.platform,updated_at=now();
  return jsonb_build_object('queued',true);
 end if;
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
  update hajji_ticket_private.threads_connections set account_id=aid,username=left(data->>'username',100),status='connected',session_hash=null,provider_session=null,updated_at=now() where registration_id=rid;delete from hajji_ticket_private.autojualan_capacity_waitlist where registration_id=rid;return jsonb_build_object('ok',true);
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
end$function$;
CREATE OR REPLACE FUNCTION hajji_ticket_private.autojualan_admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); cid uuid; cfg hajji_ticket_private.autojualan_settings; c hajji_ticket_private.autojualan_content; m record; target record; dayno integer; slot integer; daily integer; dates date; dur integer; td integer; wd integer; p text; nm text; selected uuid[]; member_ids text[]; n integer:=0; skip_n integer:=0; slots integer; chosen uuid[]; rendered text; code text; link text; stamp timestamptz; offs int; r jsonb; destination_kind text; times jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 if op='capacity-waitlist' then
  return (with waiting as (select r.name,w.platform,w.requested_at from hajji_ticket_private.autojualan_capacity_waitlist w join hajji_ticket_private.registrations r on r.id=w.registration_id where r.status='approved' and not coalesce(r.access_suspended,false) and not exists(select 1 from hajji_ticket_private.threads_connections x where x.registration_id=w.registration_id and x.account_id is not null))
   select jsonb_build_object('count',(select count(*) from waiting),'entries',coalesce((select jsonb_agg(to_jsonb(z) order by z.requested_at) from (select * from waiting order by requested_at limit 20) z),'[]'::jsonb)));
 end if;
 if op='bank-content' then
 return jsonb_build_object('contents',coalesce((select jsonb_agg(to_jsonb(z) order by z.destination,z.title,z.id) from (select c.id,c.title,c.category,c.destination,c.body,c.media_url,c.media_type from hajji_ticket_private.autojualan_content c where not c.archived and c.destination in ('threads','wa_status','wa_group') and not (lower(trim(c.title))='tes' and lower(trim(c.body))='test')) z),'[]'::jsonb));
 end if;
 select * into cfg from hajji_ticket_private.autojualan_settings where id;
 if op='set-pilot' then
  if data->>'confirm' is distinct from 'true' then raise exception 'Konfirmasi diperlukan.';end if;
  nm=nullif(data->>'registration_id','');
  if nm is not null and not exists(select 1 from hajji_ticket_private.registrations where id=nm and status='approved' and not access_suspended) then raise exception 'Member aktif tidak ditemukan.';end if;
  if cfg.auto_enabled then raise exception 'Matikan mode global sebelum memilih pilot.';end if;
  update hajji_ticket_private.autojualan_settings set pilot_registration_id=nm where id;
  perform hajji_ticket_private.autojualan_wake();
 elsif op='save-settings' then
  update hajji_ticket_private.autojualan_settings set planner_enabled=(data->>'planner_enabled')::boolean,duration=(data->>'duration')::integer,threads_daily=(data->>'threads_daily')::integer,whatsapp_daily=(data->>'whatsapp_daily')::integer where id;
  if data ? 'auto_enabled' then update hajji_ticket_private.autojualan_settings set auto_enabled=(data->>'auto_enabled')::boolean,pilot_registration_id=case when (data->>'auto_enabled')::boolean or cfg.auto_enabled then null else pilot_registration_id end where id;end if;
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
 'campaigns',(select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]'::jsonb) from (select a.id,a.name,a.platform,a.destination,a.daily_times,a.start_date,a.duration,a.status,a.dispatch_state,a.approved_at,a.created_at,(a.auto_registration_id is not null) as automatic,(select count(*) from hajji_ticket_private.autojualan_plan b where b.campaign_id=a.id and b.delivery_state in ('scheduled','publishing','published')) accepted,(select count(*) from hajji_ticket_private.autojualan_plan b where b.campaign_id=a.id and b.delivery_state='published') published,(select count(*) from hajji_ticket_private.autojualan_plan b where b.campaign_id=a.id and b.delivery_state in ('uncertain','failed','sending','cancelling')) issues,(select count(*) from hajji_ticket_private.autojualan_plan b where b.campaign_id=a.id and b.delivery_state='cancelled') cancelled,(select count(*) from hajji_ticket_private.autojualan_plan b where b.campaign_id=a.id) drafts from hajji_ticket_private.autojualan_campaigns a order by a.created_at desc limit 100)t));
end $function$;
