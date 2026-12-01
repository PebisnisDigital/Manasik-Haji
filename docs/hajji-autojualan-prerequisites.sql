-- Keep codes stable until actual publication, not just provider acceptance or the calendar end.
create or replace function hajji_ticket_private.autojualan_codes_locked(rid text) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from hajji_ticket_private.autojualan_campaigns c
 where c.auto_registration_id=rid and c.auto_closed_at is null and
 (not exists(select 1 from hajji_ticket_private.autojualan_plan p where p.campaign_id=c.id)
 or exists(select 1 from hajji_ticket_private.autojualan_plan p where p.campaign_id=c.id
 and p.delivery_state is distinct from 'published'
 and not (c.dispatch_state='paused' and p.delivery_state='cancelled'))));
$$;
revoke all on function hajji_ticket_private.autojualan_codes_locked(text) from public,anon,authenticated;
create or replace function hajji_ticket_private.guard_affiliate_code_change() returns trigger language plpgsql set search_path='' as $$
declare code_edit boolean:=new.code is distinct from old.code;
 coupon_edit boolean:=new.coupon_code is distinct from old.coupon_code or new.parent_coupon_code is distinct from old.parent_coupon_code;

begin
 if not code_edit and not coupon_edit then return new;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.registration_id,48172));
 if hajji_ticket_private.autojualan_codes_locked(old.registration_id) then raise exception 'Kode affiliate, link dan kupon terkunci sampai semua konten AUTOJUALAN selesai terbit. Jika ada jadwal gagal, hubungi admin.';end if;
 if code_edit then
  if old.code_changed_at+interval '30 days'>now() then raise exception 'Kode affiliate baru bisa diubah lagi pada % WIB.',to_char((old.code_changed_at+interval '30 days') at time zone 'Asia/Jakarta','DD/MM/YYYY HH24:MI');end if;
  new.code_changed_at:=now();
 end if;
 if coupon_edit then
  if old.coupon_changed_at+interval '30 days'>now() then raise exception 'Kode kupon baru bisa diubah lagi pada % WIB.',to_char((old.coupon_changed_at+interval '30 days') at time zone 'Asia/Jakarta','DD/MM/YYYY HH24:MI');end if;
  new.coupon_changed_at:=now();
 end if;
 return new;
end $$;
revoke all on function hajji_ticket_private.guard_affiliate_code_change() from public,anon,authenticated;

CREATE OR REPLACE FUNCTION hajji_ticket_private.autojualan_member(rid text, op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m record; t record; b record; cfg hajji_ticket_private.autojualan_settings; dest text; slots jsonb; cid uuid; d date:=(now() at time zone 'Asia/Jakarta')::date+1; n int; ix int; rendered text; stamp timestamptz; total int:=0; actual int; expected int; targets jsonb; sig text; prefix text; affiliate_ready boolean; code_ready boolean; coupon_ready boolean; parent_ready boolean; code_until timestamptz; coupon_until timestamptz;
begin
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(rid,48172));
 select * into cfg from hajji_ticket_private.autojualan_settings where id;
 select coalesce(a.code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.code not like 'HJ-%',false),coalesce(a.coupon_code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and a.coupon_code not like 'HJ-%',false),exists(select 1 from hajji_ticket_private.promo_coupons pc where pc.code=a.parent_coupon_code and pc.enabled),a.code_changed_at+interval '30 days',a.coupon_changed_at+interval '30 days'
 into code_ready,coupon_ready,parent_ready,code_until,coupon_until from hajji_ticket_private.affiliate_members a where a.registration_id=rid and a.active and a.approved_at is not null;
 affiliate_ready:=coalesce(code_ready and coupon_ready and parent_ready,false);
 if op='auto-status' then
  return jsonb_build_object('enabled',hajji_ticket_private.autojualan_allowed(rid),'pilot',not cfg.auto_enabled and cfg.pilot_registration_id=rid,'affiliate_ready',affiliate_ready,'code_ready',coalesce(code_ready,false),'coupon_ready',coalesce(coupon_ready,false),'parent_ready',coalesce(parent_ready,false),'codes_locked',hajji_ticket_private.autojualan_codes_locked(rid),'code_edit_after',code_until,'coupon_edit_after',coupon_until,'packages',coalesce((select jsonb_agg(to_jsonb(z) order by z.start_date,z.target_id) from (select c.id,c.auto_target_id target_id,c.destination,c.dispatch_state,c.start_date,c.duration,count(p.id) total,count(p.id) filter(where p.delivery_state in ('scheduled','publishing','published')) accepted,count(p.id) filter(where p.delivery_state='published') published,count(p.id) filter(where p.delivery_state='draft') queued,count(p.id) filter(where p.delivery_state in ('failed','uncertain','sending','cancelling')) issues,count(p.id) filter(where p.delivery_state='cancelled') cancelled from hajji_ticket_private.autojualan_campaigns c left join hajji_ticket_private.autojualan_plan p on p.campaign_id=c.id where c.auto_registration_id=rid and c.auto_closed_at is null group by c.id)z),'[]'::jsonb));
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
 if not affiliate_ready then raise exception 'Lengkapi dan simpan kode affiliate serta kode kupon pribadi dan pilih kupon induk aktif sebelum mengaktifkan AUTOJUALAN.';end if;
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
end $function$;
