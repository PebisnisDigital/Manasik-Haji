-- AUTOJUALAN free affiliate identity. Candidate only; apply after commission settings migration and before verification migration.
-- Existing paid rows retain exactly the original amount/status/program invariant.
BEGIN;
ALTER TABLE hajji_ticket_private.registrations ADD COLUMN affiliate_email_verified_at timestamptz;
ALTER TABLE hajji_ticket_private.registrations
 DROP CONSTRAINT registrations_program_check,
 DROP CONSTRAINT registrations_status_check,
 DROP CONSTRAINT registrations_dynamic_amount_check,
 ADD CONSTRAINT registrations_program_check CHECK(program IN ('hajj','umrah','affiliate_only')),
 ADD CONSTRAINT registrations_status_check CHECK(status IN ('pending','reported','approved','affiliate_only')),
 ADD CONSTRAINT registrations_dynamic_amount_check CHECK(
 (program IN ('hajj','umrah') AND status IN ('pending','reported','approved') AND affiliate_email_verified_at IS NULL AND amount BETWEEN 1000 AND 999999 AND discount>=0 AND amount+discount BETWEEN 10000 AND 999999)
 OR
 (program='affiliate_only' AND status='affiliate_only' AND amount=0 AND discount=0 AND referral_commission=0 AND referrer_id IS NULL AND coupon_code IS NULL AND payment_method IS NULL AND transfer_destination IS NULL AND reference IS NULL AND bank_reference IS NULL AND claimed IS NULL AND approved IS NULL AND approved_by IS NULL AND affiliate_email_verified_at IS NOT NULL AND email IS NOT NULL AND email=lower(trim(email)) AND email~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' AND phone~'^628[0-9]{7,12}$')
 );
CREATE UNIQUE INDEX registrations_free_email_unique ON hajji_ticket_private.registrations(lower(trim(email))) WHERE program='affiliate_only';
CREATE UNIQUE INDEX registrations_free_phone_unique ON hajji_ticket_private.registrations(hajji_ticket_private.normalize_phone(phone)) WHERE program='affiliate_only';
-- No generic edit/admin/mutation may convert an identity to a paid ticket.
-- Upgrade will require a separately reviewed invoice/settlement state machine.
CREATE OR REPLACE FUNCTION hajji_ticket_private.guard_affiliate_only_identity()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $function$
BEGIN
 IF (OLD.program='affiliate_only' OR NEW.program='affiliate_only') AND
  (NEW.program IS DISTINCT FROM OLD.program OR NEW.status IS DISTINCT FROM OLD.status OR NEW.email IS DISTINCT FROM OLD.email OR NEW.phone IS DISTINCT FROM OLD.phone OR NEW.affiliate_email_verified_at IS DISTINCT FROM OLD.affiliate_email_verified_at)
 THEN RAISE EXCEPTION 'Identitas Affiliate Kontes harus diverifikasi ulang; gunakan prosedur resmi.' USING errcode='42501'; END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION hajji_ticket_private.guard_affiliate_only_identity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_affiliate_only_identity BEFORE UPDATE ON hajji_ticket_private.registrations
FOR EACH ROW EXECUTE FUNCTION hajji_ticket_private.guard_affiliate_only_identity();

CREATE OR REPLACE FUNCTION hajji_ticket_private.gateway(k text, op text, secret text, ip text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg hajji_ticket_private.settings; r hajji_ticket_private.registrations; t text; newsecret text; result jsonb; n integer; rid text; coupon jsonb; mail text; phone_norm text; method text; banks jsonb; destination jsonb; selected_bank text; found_candidate boolean; lookup_state text; am hajji_ticket_private.affiliate_members; alias_code text; progress_row hajji_ticket_private.member_journey_progress; 
begin
 select * into cfg from hajji_ticket_private.settings where id;
 banks=hajji_ticket_private.bank_options(cfg);
 if cfg.gateway_hash='' or k is null or length(k)<>64 or hajji_ticket_private.hash(k)<>cfg.gateway_hash then raise exception 'Layanan tidak tersedia.' using errcode='42501'; end if;
 cfg.ticket_price:=(hajji_ticket_private.price_schedule_state(cfg.ticket_price)->>'price')::integer;
 if op not in ('get','create','report','magic-link','redeem','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read','affiliate-follow-up','affiliate-network','lookup','resume','progress-get','progress-save','support-group') then raise exception 'Permintaan tidak valid.'; end if;
 if op not in ('get','progress-get','progress-save','support-group') then
  insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash(coalesce(ip,'unknown')))
  on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
  if n>60 then return jsonb_build_object('error','Terlalu banyak permintaan. Coba lagi nanti.'); end if;
 end if;
 if secret~'^[a-f0-9]{64}$' then
  select * into r from hajji_ticket_private.registrations where secret_hash=hajji_ticket_private.hash(secret);
  if r.id is null then select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.links l on l.registration_id=rr.id join hajji_ticket_private.sessions s on s.link_hash=l.token_hash where s.secret_hash=hajji_ticket_private.hash(secret) and not l.revoked and rr.status='approved' and not rr.access_suspended; end if;
 end if;
 -- Free entry is a verified non-purchase identity. No paid side effects.
 if r.program='affiliate_only' then
  if r.status is distinct from 'affiliate_only' or r.access_suspended then
   if op='get' then return jsonb_build_object('registration',null);end if;
   raise exception 'Akses affiliate tidak aktif.' using errcode='42501';
  end if;
  if op not in ('get','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read') then
   raise exception 'Menu ini khusus member berbayar.' using errcode='42501';
  end if;
  if op='get' then
   return jsonb_build_object('registration',jsonb_build_object('id',r.id,'name',r.name,'program',r.program,'avatar',r.avatar,'status',r.status,'access_suspended',false),'memberAreaAccess','affiliate_only');
  end if;
 end if;
 if op='affiliate-network' then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended then raise exception 'Akses member aktif diperlukan.' using errcode='42501';end if;
  if data ? 'offset' and coalesce(data->>'offset','') !~ '^[0-9]{1,6}$' then raise exception 'Halaman jaringan tidak valid.';end if;
  -- The root is the verified session only. Any client-supplied root/member ID is ignored.
  return jsonb_build_object('network',hajji_ticket_private.affiliate_network(r.id,coalesce((data->>'offset')::integer,0)));
 end if;
 if op='affiliate-proof' then
  if r.id is null or r.status not in ('approved','affiliate_only') or r.access_suspended then raise exception 'Tiket aktif diperlukan.' using errcode='42501';end if;
  select jsonb_build_object('proof',encode(p.image_bytes,'base64')) into result from hajji_ticket_private.affiliate_payout_proofs p join hajji_ticket_private.affiliate_withdrawals w on w.id=p.withdrawal_id where w.registration_id=r.id and w.status='paid' and w.id=(data->>'id')::uuid;
  if result is null then raise exception 'Bukti transfer tidak tersedia.';end if;
  return result;
 end if;
 if op='support-group' then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended then raise exception 'Akses member aktif diperlukan.' using errcode='42501';end if;
  return jsonb_build_object('url',cfg.whatsapp_group_url);
 end if;
 -- A browser may be shared by a previous registrant. Never treat its cookie as a match for unrelated identity.
 if op='create' and r.id is not null and not hajji_ticket_private.identity_typo_match(r.name,r.email,r.phone,data->>'name',data->>'email',data->>'phone') then
  r=null;
 end if;
 if op='lookup' then
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or length(coalesce(data->>'email',''))>150 or coalesce(data->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or coalesce(data->>'phone','') !~ '^(\+?62|0)8[0-9]{7,12}$' then raise exception 'Periksa kembali nama, email, dan nomor WA.';end if;
  mail=lower(trim(data->>'email'));phone_norm=hajji_ticket_private.normalize_phone(data->>'phone');
  if r.id is not null and hajji_ticket_private.identity_typo_match(r.name,r.email,r.phone,data->>'name',mail,phone_norm) then
   lookup_state=case when r.access_suspended then 'suspended' else 'verified' end;
   if r.access_suspended then r=null;end if;
  else
   -- Recovery tolerates a minor typo in ONE field only; other two must match.
   -- Count all possible matches, including unpaid and suspended records.
   insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash('lookup-recovery:'||coalesce(ip,'unknown')))
   on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
   if n>10 then return jsonb_build_object('error','Terlalu banyak percobaan. Coba kembali dalam 30 menit.');end if;
   found_candidate=hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone');
   r=null;
   select count(*),min(rr.id) into n,rid from hajji_ticket_private.registrations rr
   where hajji_ticket_private.identity_typo_match(rr.name,rr.email,rr.phone,data->>'name',mail,phone_norm);
   if n=1 then
    select * into r from hajji_ticket_private.registrations where id=rid for update;
    if hajji_ticket_private.identity_typo_match(r.name,r.email,r.phone,data->>'name',mail,phone_norm) then
     if r.access_suspended then
      r=null;lookup_state='suspended';
     elsif r.status='approved' then
      t=hajji_ticket_private.issue_link(r.id);
      newsecret=hajji_ticket_private.random_token();
      insert into hajji_ticket_private.sessions(secret_hash,link_hash) values(hajji_ticket_private.hash(newsecret),hajji_ticket_private.hash(split_part(t,'#token=',2)));
      lookup_state='verified';
     elsif r.status in ('pending','reported') then
      -- Recover the existing invoice, not a second registration. Never mark a ticket paid here.
      newsecret=hajji_ticket_private.random_token();
      update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(newsecret) where id=r.id returning * into r;
      lookup_state='verified';
     else
      r=null;lookup_state='review';
     end if;
    else
     r=null;lookup_state='review';
    end if;
   else
    lookup_state=case when found_candidate or n>0 then 'review' else 'new' end;
   end if;
  end if;
 elsif op in ('progress-get','progress-save') then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended or data->>'member_id' is distinct from r.id then raise exception 'Tiket aktif diperlukan.';end if;
  if op='progress-save' then
   -- Sync rate is per verified registration; shared Wi-Fi does not consume another member's quota.
   insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash('member-progress:'||r.id))
   on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
   if n>100 then return jsonb_build_object('error','Sinkronisasi terlalu sering. Progres lokal tetap tersimpan; coba lagi nanti.');end if;
   if jsonb_typeof(data->'snapshot') is distinct from 'object' or octet_length((data->'snapshot')::text)>32000 or coalesce(data->>'rank','') !~ '^[0-9]{1,3}$' or (data->>'rank')::integer not between 0 and 168 then raise exception 'Checkpoint tidak valid.';end if;
   if exists(select 1 from jsonb_each(data->'snapshot') e where length(e.key)>150 or e.key !~ '^(manasik-(hajj-|miqat-room-|arrival-walk-|continuous-|sai-approach-|tahallul-approach-|tawaf-quest-|sai-quest-|tahallul-quest-|aqabah-activities-|arafah-activities-|muzdalifah-activities-|mina-camp-|mina-activity-|arafah-activity-|city-stars-|travel-story-|player-appearance-)|umroh-digital-(preview-|checkpoint-))' or jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>6000) then raise exception 'Data checkpoint tidak valid.';end if;
   insert into hajji_ticket_private.member_journey_progress(registration_id,program,rank,snapshot) values(r.id,r.program,(data->>'rank')::integer,hajji_ticket_private.merge_member_progress('{}'::jsonb,data->'snapshot',true))
   on conflict(registration_id,program) do update set rank=greatest(member_journey_progress.rank,excluded.rank),snapshot=hajji_ticket_private.merge_member_progress(member_journey_progress.snapshot,excluded.snapshot,excluded.rank>member_journey_progress.rank),updated_at=now();
  end if;
  select * into progress_row from hajji_ticket_private.member_journey_progress where registration_id=r.id and program=r.program;
  return jsonb_build_object('progress',case when progress_row.registration_id is null then null else jsonb_build_object('rank',progress_row.rank,'snapshot',progress_row.snapshot) end);
 elsif op='coupon' then
  coupon=case when data ? 'reward_ref' then hajji_ticket_private.landing_reward_coupon(data->>'reward_ref') else hajji_ticket_private.quote_coupon(data->>'code') end;
  return jsonb_build_object('coupon',coupon,'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',null);
 elsif op='affiliate-follow-up' then
  return hajji_ticket_private.affiliate_follow_up(r.id,data->>'buyer_id');
 elsif op in ('affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-notification-read') then
  if r.id is null or r.status not in ('approved','affiliate_only') or r.access_suspended then raise exception 'Tiket aktif diperlukan.' using errcode='42501';end if;
  if op='affiliate-request' then insert into hajji_ticket_private.affiliate_members(registration_id) values(r.id) on conflict do nothing;end if;
  select * into am from hajji_ticket_private.affiliate_members where registration_id=r.id for update;
  if op='affiliate-notification-read' then
  if coalesce(data->>'through_id','') !~ '^[0-9]{1,18}$' then raise exception 'Notifikasi tidak valid.';end if;
  update hajji_ticket_private.affiliate_payout_events set member_read_at=now() where registration_id=r.id and id<=(data->>'through_id')::bigint and member_read_at is null;
 end if;
 if op='affiliate-bank-save' then
   if am.approved_at is null then raise exception 'Affiliate terverifikasi diperlukan.';end if;
   if length(trim(coalesce(data->>'bank',''))) not between 2 and 40 or length(trim(coalesce(data->>'holder',''))) not between 2 and 80 or trim(coalesce(data->>'account','')) !~ '^[0-9]{5,30}$' then raise exception 'Lengkapi rekening tujuan.';end if;
   insert into hajji_ticket_private.affiliate_bank_profiles(registration_id,bank,holder,account) values(r.id,trim(data->>'bank'),trim(data->>'holder'),trim(data->>'account'))
   on conflict(registration_id) do update set bank=excluded.bank,holder=excluded.holder,account=excluded.account,updated_at=now();
  end if;
  if op='affiliate-withdraw' then
   if data->'use_saved_bank'='true'::jsonb then
    select data||jsonb_build_object('bank',bp.bank,'holder',bp.holder,'account',bp.account) into destination from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and to_jsonb(bp.updated_at)=data->'bank_version';
    if destination is null then raise exception 'Rekening belum tersimpan atau telah berubah. Muat ulang saldo dan periksa kembali.';end if;
    data:=destination;
   end if;
   perform hajji_ticket_private.request_affiliate_withdrawal(r.id,data);
  end if;
  if op='affiliate-save' then
   if r.program='affiliate_only' and not exists(select 1 from hajji_ticket_private.referral_settings where id and enabled and free_commission_percent is not null) then raise exception 'Program Affiliate Kontes belum dibuka.';end if;
   if am.approved_at is null or not am.active then raise exception 'Affiliate belum aktif.';end if;
   alias_code=upper(trim(coalesce(data->>'code','')));
   if alias_code !~ '^[A-Z0-9][A-Z0-9-]{2,29}$' or alias_code ~ '^HJ-' or lower(alias_code) in ('kontes','daftar-affiliate','member-area','uji-kota','bankkonten','index','checkout','affiliate','account','admin','studio','peserta','certificate-admin','voice-admin','verify','offline','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure','character-preview','api','assets','public') then raise exception 'Kode tidak valid atau dicadangkan.';end if;
   perform pg_catalog.pg_advisory_xact_lock(940622);
   if exists(select 1 from hajji_ticket_private.promo_coupons where code=alias_code) then raise exception 'Kode sudah digunakan.';end if;
   insert into hajji_ticket_private.affiliate_aliases(code,registration_id) values(alias_code,r.id) on conflict do nothing;
   if not exists(select 1 from hajji_ticket_private.affiliate_aliases where code=alias_code and registration_id=r.id) then raise exception 'Kode sudah digunakan affiliate lain.';end if;
   if data->>'kind'='coupon' then
    if not exists(select 1 from hajji_ticket_private.promo_coupons p where p.code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code,''))) and p.enabled) then raise exception 'Pilih kupon induk aktif.';end if;
    update hajji_ticket_private.affiliate_members set coupon_code=alias_code,parent_coupon_code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code))) where registration_id=r.id returning * into am; else update hajji_ticket_private.affiliate_members set code=alias_code where registration_id=r.id returning * into am;end if;
  end if;
  return jsonb_build_object('affiliate',jsonb_build_object('wallet',hajji_ticket_private.affiliate_wallet(r.id),'payout_inbox',hajji_ticket_private.payout_inbox(r.id,false),'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null,'withdrawals',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'reference',w.reference,'note',w.note,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=w.id)) order by w.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals w where w.registration_id=r.id),'code',coalesce(am.code,r.id),'coupon_code',coalesce(am.coupon_code,am.code,r.id),'member_id',r.id,'member_name',r.name,'buyers',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created desc),'[]'::jsonb) from (select x.id,left(x.name,60) as name,x.program,x.status,x.amount,x.created,case when x.status='approved' then x.referral_commission else 0 end as commission from hajji_ticket_private.registrations x where x.referrer_id=r.id order by x.created desc limit 100)b),'requested',am.registration_id is not null,'eligible',coalesce(am.active and am.approved_at is not null,false) and (r.program<>'affiliate_only' or exists(select 1 from hajji_ticket_private.referral_settings where id and enabled and free_commission_percent is not null)),'parent_coupon_code',am.parent_coupon_code,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'discount',case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p where p.enabled),'discount',coalesce((select case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end from hajji_ticket_private.promo_coupons p where p.code=am.parent_coupon_code and p.enabled),0),'enabled',(select enabled and (r.program<>'affiliate_only' or free_commission_percent is not null) from hajji_ticket_private.referral_settings where id),'commission_percent',(select case when r.program='affiliate_only' then free_commission_percent else commission_percent end from hajji_ticket_private.referral_settings where id),'referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved'),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')),'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',hajji_ticket_private.public_row(r),'memberAreaAccess',case when r.program='affiliate_only' then 'affiliate_only' else 'paid' end);
 elsif op='create' and r.id is null then
  if not cfg.enabled and not exists(select 1 from hajji_ticket_private.qris_config where id and enabled) then raise exception 'Pendaftaran belum dibuka.'; end if;
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or coalesce(data->>'phone','') !~ '^(\+?62|0)8[0-9]{7,12}$' or coalesce(data->>'program','') not in ('hajj','umrah') or coalesce(data->>'avatar','') not in ('male','female') or data->'consent' is distinct from 'true'::jsonb then raise exception 'Lengkapi data pendaftaran.'; end if;
  mail=lower(trim(coalesce(data->>'email','')));phone_norm=regexp_replace(regexp_replace(data->>'phone','^\+',''),'^0','62');
  if length(mail)>150 or mail !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Email belum valid.';end if;
  perform pg_catalog.pg_advisory_xact_lock(940621);
  if hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone') then raise exception 'Ada kemungkinan data sudah terdaftar. Cek ulang nama, email, dan nomor WA sebelum membayar lagi.';end if;
  method=coalesce(data->>'method','');
  if method not in ('qris','transfer') or (method='transfer' and not cfg.enabled) or (method='qris' and not exists(select 1 from hajji_ticket_private.qris_config where id and enabled)) then raise exception 'Pilih metode pembayaran yang tersedia.';end if;
  if method='transfer' then
   selected_bank=coalesce(nullif(data->>'bank_id',''),'primary');
   select value into destination from jsonb_array_elements(banks) where value->>'id'=selected_bank;
   if destination is null then raise exception 'Rekening tidak tersedia. Pilih kembali metode pembayaran.';end if;
  end if;
  coupon=hajji_ticket_private.quote_coupon(data->>'coupon');
  if data ? 'expected_amount' and (data->>'expected_amount')::integer is distinct from (coupon->>'amount')::integer then raise exception 'Harga berubah. Pakai ulang kode kupon sebelum membayar.';end if;
  if coalesce(coupon->>'code','')<>'' and exists(select 1 from hajji_ticket_private.registrations where id=coupon->>'referrer_id' and (lower(email)=mail or regexp_replace(regexp_replace(phone,'^\+',''),'^0','62')=phone_norm)) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;
  rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));newsecret=hajji_ticket_private.random_token();
  insert into hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,payment_method,amount,discount,referrer_id,referral_commission,transfer_destination,coupon_code) values(rid,hajji_ticket_private.hash(newsecret),trim(data->>'name'),data->>'phone',mail,data->>'program',data->>'avatar',method,(coupon->>'amount')::integer,(coupon->>'discount')::integer,coupon->>'referrer_id',(coupon->>'commission')::integer,destination,nullif(coupon->>'code','')) returning * into r;
 elsif op='report' then
  if r.id is null or r.payment_method='qris' or length(trim(coalesce(data->>'reference',''))) not between 4 and 120 then raise exception 'Isi referensi transfer yang valid.'; end if;
  update hajji_ticket_private.registrations set status='reported',reference=trim(data->>'reference'),claimed=now() where id=r.id and status in ('pending','reported') returning * into r;
  if r.id is null then raise exception 'Tiket sudah aktif. Muat ulang.'; end if;
 elsif op='magic-link' then
  select * into r from hajji_ticket_private.registrations where id=r.id for update;
  if r.id is null or r.access_suspended or r.status<>'approved' or not (r.secret_hash=hajji_ticket_private.hash(secret) or exists(select 1 from hajji_ticket_private.sessions s join hajji_ticket_private.links l on l.token_hash=s.link_hash where s.secret_hash=hajji_ticket_private.hash(secret) and l.registration_id=r.id and not l.revoked)) then raise exception 'Akses telah berubah. Gunakan Magic Link terbaru.';end if;
  t=hajji_ticket_private.issue_link(r.id);
 elsif op='resume' then
  if coalesce(data->>'token','') !~ '^[a-f0-9]{64}$' then raise exception 'Tautan pemulihan tidak valid.';end if;
  select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.resume_tokens l on l.registration_id=rr.id where l.token_hash=hajji_ticket_private.hash(data->>'token') and not l.used and l.expires_at>clock_timestamp() and rr.status in ('pending','reported') and not rr.access_suspended;
  if r.id is null then raise exception 'Tautan pemulihan tidak aktif. Minta tautan terbaru kepada admin.';end if;
  select * into r from hajji_ticket_private.registrations where id=r.id for update;
  if r.id is null or r.status not in ('pending','reported') or r.access_suspended then raise exception 'Status tiket berubah. Hubungi admin.';end if;
  update hajji_ticket_private.resume_tokens set used=true where token_hash=hajji_ticket_private.hash(data->>'token') and registration_id=r.id and not used and expires_at>clock_timestamp();
  if not found then raise exception 'Tautan pemulihan sudah digunakan atau kedaluwarsa.';end if;
  newsecret=hajji_ticket_private.random_token();
  update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(newsecret) where id=r.id returning * into r;
 elsif op='redeem' then
  if coalesce(data->>'token','') !~ '^[a-f0-9]{64}$' then raise exception 'Magic link tidak valid.'; end if;
  select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.links l on l.registration_id=rr.id where l.token_hash=hajji_ticket_private.hash(data->>'token') and not l.revoked and rr.status='approved' and not rr.access_suspended;
  if r.id is null then raise exception 'Magic link tidak aktif.'; end if;
  select * into r from hajji_ticket_private.registrations where id=r.id for update;
  if r.status<>'approved' or r.access_suspended or not exists(select 1 from hajji_ticket_private.links where token_hash=hajji_ticket_private.hash(data->>'token') and registration_id=r.id and not revoked) then raise exception 'Magic link tidak aktif.';end if;
  newsecret=hajji_ticket_private.random_token();
  insert into hajji_ticket_private.sessions(secret_hash,link_hash) values(hajji_ticket_private.hash(newsecret),hajji_ticket_private.hash(data->>'token'));
 end if;
 result=jsonb_build_object('ticket',jsonb_build_object('amount',cfg.ticket_price,'bank',coalesce(r.transfer_destination->>'bank',cfg.bank),'account',coalesce(r.transfer_destination->>'account',cfg.account),'holder',coalesce(r.transfer_destination->>'holder',cfg.holder),'bank_options',banks,'manual_enabled',cfg.enabled or r.transfer_destination is not null,'qris_enabled',(select enabled from hajji_ticket_private.qris_config where id),'qris_test',(select test_mode from hajji_ticket_private.qris_config where id),'enabled',cfg.enabled or (select enabled from hajji_ticket_private.qris_config where id)),'registration',hajji_ticket_private.public_row(r));
 if r.status='approved' and not r.access_suspended and r.program in ('hajj','umrah') then result=result||jsonb_build_object('memberAreaAccess','paid');end if;
 if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;
 if t is not null then result=result||jsonb_build_object('href',t); end if;
 if newsecret is not null then result=result||jsonb_build_object('secret',newsecret); end if;
 return result;
end $function$
;

CREATE OR REPLACE FUNCTION hajji_ticket_private.admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r hajji_ticket_private.registrations; cfg hajji_ticket_private.settings; uid uuid:=auth.uid(); rid text:=data->>'id'; result jsonb; search text:=left(coalesce(data->>'search',''),100); state text:=coalesce(data->>'status',''); offs integer:=greatest(0,least(100000,coalesce((data->>'offset')::integer,0))); n integer; extras jsonb; item jsonb; coupon jsonb;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501'; end if;
 if rid is not null and exists(select 1 from hajji_ticket_private.registrations where id=rid and program='affiliate_only')
  and op in ('approve','activate-member','edit-member','edit','delete','reset-link','resume-link','issue','revoke') then
  raise exception 'Kelola Affiliate Kontes dari menu Affiliate; bukan pendaftaran pembayaran.' using errcode='42501';
 end if;
 if op in ('pricing-get','pricing-save','coupon-save','coupon-remove','price-schedule-save','price-schedule-stop') then
  return hajji_ticket_private.pricing_admin(op,data);
 elsif op='support-group-get' then
  return jsonb_build_object('url',(select whatsapp_group_url from hajji_ticket_private.settings where id));
 elsif op='support-group-save' then
  if coalesce(trim(data->>'url'),'') !~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$' then raise exception 'Masukkan link undangan grup WhatsApp yang valid.';end if;
  update hajji_ticket_private.settings set whatsapp_group_url=trim(data->>'url') where id returning * into cfg;
  result=jsonb_build_object('url',cfg.whatsapp_group_url);
 elsif op='manual-coupon' then
  coupon=hajji_ticket_private.quote_coupon(data->>'code');
  return coupon||jsonb_build_object('referrer_name',(select name from hajji_ticket_private.registrations where id=coupon->>'referrer_id'));
 elsif op='manual-checkout' then
  if data->'registration_only' is distinct from 'true'::jsonb then raise exception 'Versi admin lama. Muat ulang halaman untuk mendaftarkan member tanpa ACC.';end if;
  if coalesce(data->>'payment_method','transfer') not in ('transfer','qris') then raise exception 'Metode pembayaran tidak valid.';end if;
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or coalesce(data->>'phone','') !~ '^([+]?62|0)8[0-9]{7,12}$' or length(trim(coalesce(data->>'email','')))>150 or coalesce(data->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or coalesce(data->>'program','') not in ('hajj','umrah') or coalesce(data->>'avatar','') not in ('male','female') then raise exception 'Lengkapi identitas dan program.';end if;
  perform pg_catalog.pg_advisory_xact_lock(940621);
  if hajji_ticket_private.possible_member(data->>'name',lower(trim(data->>'email')),data->>'phone') then raise exception 'Data member sudah ada atau mirip. Cari member tersebut sebelum membuat tiket baru.';end if;
  select * into cfg from hajji_ticket_private.settings where id for share;
  coupon=hajji_ticket_private.quote_coupon(data->>'coupon');
  if coalesce(data->>'amount','') !~ '^[0-9]{1,9}$' or (data->>'amount')::integer is distinct from (coupon->>'amount')::integer then raise exception 'Harga atau kupon berubah. Periksa ulang total pembayaran.';end if;
  if exists(select 1 from hajji_ticket_private.registrations x where x.id=coupon->>'referrer_id' and (lower(x.email)=lower(trim(data->>'email')) or hajji_ticket_private.normalize_phone(x.phone)=hajji_ticket_private.normalize_phone(data->>'phone'))) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;
  rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,payment_method,amount,status,approved,approved_by,bank_reference,discount,referrer_id,referral_commission,coupon_code)
  values(rid,hajji_ticket_private.hash(hajji_ticket_private.random_token()),trim(data->>'name'),hajji_ticket_private.normalize_phone(data->>'phone'),lower(trim(data->>'email')),data->>'program',data->>'avatar',coalesce(data->>'payment_method','transfer'),(coupon->>'amount')::integer,'pending',null,null,null,(coupon->>'discount')::integer,coupon->>'referrer_id',(coupon->>'commission')::integer,nullif(coupon->>'code','')) returning * into r;
  result=jsonb_build_object('id',rid,'status','pending','amount',r.amount,'discount',r.discount);

 elsif op='member-list' then
  select * into cfg from hajji_ticket_private.settings where id;
  select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),'reported',count(*) filter(where status='reported'),'approved',count(*) filter(where status='approved' and not access_suspended),'revenue',coalesce(sum(amount) filter(where status='approved'),0)) into result from hajji_ticket_private.registrations where program in ('hajj','umrah');
  return (
   with game_rows as (
    select gr.id,gr.name,gr.phone,gr.email,gr.program,gr.avatar,gr.status,gr.amount,gr.discount,gr.referrer_id,gr.referral_commission,gr.payment_method,gr.transfer_destination,gr.reference,gr.bank_reference,gr.created,gr.claimed,gr.approved,gr.access_suspended,gr.updated_at,
    (select rr.name from hajji_ticket_private.registrations rr where rr.id=gr.referrer_id) as referrer_name,
    (exists(select 1 from hajji_ticket_private.audit a where a.registration_id=gr.id and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test)) as manual_registration,
    case when gr.status='approved' or gr.approved is not null or gr.bank_reference is not null then 'paid' when exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test) then 'real_qris' when exists(select 1 from hajji_ticket_private.registrations child where child.referrer_id=gr.id) then 'referrals' else null end as delete_block_reason,
    'game'::text as kind,exists(select 1 from hajji_ticket_private.kulwa_leads l where l.converted_registration_id=gr.id) as kulwa_registered
    from hajji_ticket_private.registrations gr where gr.program in ('hajj','umrah')
   ), leads as (
    select l.id::text as id,l.name,l.email,l.phone,l.created_at as created,l.affiliate_id as referrer_id,l.source_code,
    (select rr.name from hajji_ticket_private.registrations rr where rr.id=l.affiliate_id) as referrer_name,'kulwa'::text as kind,'lead'::text as status
    from hajji_ticket_private.kulwa_leads l where not exists(select 1 from hajji_ticket_private.registrations gr where gr.id=l.converted_registration_id)
   ), combined as (
    select g.id,g.created,to_jsonb(g) as entry from game_rows g
    where (state='' or (state='suspended' and g.access_suspended) or (state=g.status and (state<>'approved' or not g.access_suspended))) and (search='' or position(lower(search) in lower(g.name||' '||g.phone||' '||g.id||' '||coalesce(g.email,'')))>0)
    union all
    select l.id,l.created,to_jsonb(l) from leads l
    where state in ('','kulwa') and (search='' or position(lower(search) in lower(l.name||' '||l.phone||' '||l.id||' '||coalesce(l.email,'')))>0)
   )
   select jsonb_build_object('summary',result,'settings',jsonb_build_object('enabled',cfg.enabled,'bank',cfg.bank,'account',cfg.account,'holder',cfg.holder,'extra_banks',cfg.extra_banks),'total',(select count(*) from combined),'member_total',(result->>'total')::bigint+(select count(*) from leads),'kulwa_only',(select count(*) from leads),'rows',(select coalesce(jsonb_agg(entry order by created desc,id),'[]'::jsonb) from (select * from combined order by created desc,id limit 25 offset offs) p))
  );
 elsif op='list' then
  select * into cfg from hajji_ticket_private.settings where id;
  select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),'reported',count(*) filter(where status='reported'),'approved',count(*) filter(where status='approved' and not access_suspended),'revenue',coalesce(sum(amount) filter(where status='approved'),0)) into result from hajji_ticket_private.registrations where program in ('hajj','umrah');
  return jsonb_build_object('summary',result,'settings',jsonb_build_object('enabled',cfg.enabled,'bank',cfg.bank,'account',cfg.account,'holder',cfg.holder,'extra_banks',cfg.extra_banks),'total', (select count(*) from hajji_ticket_private.registrations where program in ('hajj','umrah') and (state='' or (state='suspended' and access_suspended) or (state=status and (state<>'approved' or not access_suspended))) and (search='' or position(lower(search) in lower(name||' '||phone||' '||id||' '||coalesce(email,'')))>0)), 'rows',(select coalesce(jsonb_agg(to_jsonb(t) order by t.created desc),'[]'::jsonb) from (select id,name,phone,email,program,avatar,status,amount,discount,referrer_id,referral_commission,payment_method,transfer_destination,reference,bank_reference,created,claimed,approved,access_suspended,updated_at,(select name from hajji_ticket_private.registrations ref where ref.id=registrations.referrer_id) as referrer_name,(exists(select 1 from hajji_ticket_private.audit a where a.registration_id=registrations.id and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=registrations.id and not q.is_test)) as manual_registration,case when status='approved' or approved is not null or bank_reference is not null then 'paid' when exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=registrations.id and not q.is_test) then 'real_qris' when exists(select 1 from hajji_ticket_private.registrations child where child.referrer_id=registrations.id) then 'referrals' else null end as delete_block_reason from hajji_ticket_private.registrations where program in ('hajj','umrah') and (state='' or (state='suspended' and access_suspended) or (state=status and (state<>'approved' or not access_suspended))) and (search='' or position(lower(search) in lower(name||' '||phone||' '||id||' '||coalesce(email,'')))>0) order by created desc,id limit 25 offset offs)t));
 elsif op='settings' then
  if data->'enabled' not in ('true'::jsonb,'false'::jsonb) or data->'enabled' is null then raise exception 'Status pendaftaran tidak valid.'; end if;
  if data->'enabled'='true'::jsonb and (data->'confirmed' is distinct from 'true'::jsonb or length(trim(coalesce(data->>'bank',''))) not between 2 and 50 or coalesce(data->>'account','') !~ '^[0-9]{6,24}$' or length(trim(coalesce(data->>'holder',''))) not between 2 and 100) then raise exception 'Konfirmasi rekening yang benar sebelum membuka pendaftaran.'; end if;
  select * into cfg from hajji_ticket_private.settings where id for update;
  extras=coalesce(data->'extra_banks',cfg.extra_banks);
  if jsonb_typeof(extras)<>'array' or jsonb_array_length(extras)>3 then raise exception 'Maksimal tiga rekening tambahan.';end if;
  for item in select value from jsonb_array_elements(extras) loop
   if jsonb_typeof(item)<>'object' or coalesce(item->>'id','') not in ('extra-1','extra-2','extra-3') or length(trim(coalesce(item->>'bank',''))) not between 2 and 50 or coalesce(item->>'account','') !~ '^[0-9]{6,24}$' or length(trim(coalesce(item->>'holder',''))) not between 2 and 100 then raise exception 'Lengkapi data setiap rekening tambahan.';end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(extras))<>jsonb_array_length(extras) then raise exception 'ID rekening ganda.';end if;
  if (select count(distinct value->>'account') from jsonb_array_elements(extras))<>jsonb_array_length(extras) or exists(select 1 from jsonb_array_elements(extras) where value->>'account'=trim(coalesce(data->>'account',''))) then raise exception 'Nomor rekening ganda.';end if;
  if extras is distinct from cfg.extra_banks and data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Konfirmasikan rekening tambahan sebelum menyimpan.';end if;
  update hajji_ticket_private.settings set extra_banks=extras,enabled=(data->>'enabled')::boolean,bank=left(trim(coalesce(data->>'bank','')),50),account=left(trim(coalesce(data->>'account','')),24),holder=left(trim(coalesce(data->>'holder','')),100) where id;
 elsif op='activate-member' then
  if data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Konfirmasi aktivasi diperlukan.';end if;
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if r.id is null or r.status not in ('pending','reported') or r.access_suspended or r.payment_method is distinct from 'transfer' then raise exception 'Pendaftaran transfer belum lunas tidak ditemukan.';end if;
  update hajji_ticket_private.registrations set status='approved',approved=now(),approved_by=uid where id=rid returning * into r;
  result=jsonb_build_object('href',hajji_ticket_private.issue_link(rid), 'affiliate_href',case when data->'single_link' is distinct from 'true'::jsonb then replace(hajji_ticket_private.issue_link(rid),'./index.html','./affiliate.html') else null end);
 elsif op='approve' then
  if data->'confirmed' is distinct from 'true'::jsonb or coalesce(data->>'amount','') !~ '^[0-9]{1,6}$' or length(trim(coalesce(data->>'bank_reference',''))) not between 4 and 120 then raise exception 'Cocokkan mutasi dan nominal tagihan terlebih dahulu.'; end if;
  update hajji_ticket_private.registrations set status='approved',approved=now(),approved_by=uid,bank_reference=lower(trim(data->>'bank_reference')) where id=rid and (status='reported' or (status='pending' and payment_method='transfer')) and amount=(data->>'amount')::integer and payment_method is distinct from 'qris' returning * into r;
  if r.id is null then raise exception 'Pendaftaran transfer tidak ditemukan, nominal tidak sesuai, atau sudah disetujui.'; end if;
 elsif op='edit-member' then
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if r.id is null then raise exception 'Member tidak ditemukan.';end if;
  if (data->>'updated_at')::timestamptz is distinct from r.updated_at then raise exception 'Data berubah. Muat ulang sebelum mengedit.';end if;
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or coalesce(data->>'phone','') !~ '^([+]?62|0)8[0-9]{7,12}$' or length(trim(coalesce(data->>'email','')))>150 or (coalesce(data->>'email','')<>'' and trim(data->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') or coalesce(data->>'program','') not in ('hajj','umrah') or coalesce(data->>'target_status','') not in ('active','suspended','unchanged') or data->'reset_access' is null or data->'reset_access' not in ('true'::jsonb,'false'::jsonb) then raise exception 'Periksa data member.';end if;
  if r.status<>'approved' and data->>'target_status'='suspended' then raise exception 'Tiket belum aktif.';end if;
  if r.status<>'approved' and data->>'target_status'='active' and (data->'confirmed' is distinct from 'true'::jsonb or (r.payment_method is distinct from 'transfer' and not (r.payment_method='qris' and exists(select 1 from hajji_ticket_private.audit a where a.registration_id=rid and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=rid and not q.is_test)))) then raise exception 'ACC manual hanya untuk pembayaran yang sudah diterima. QRIS online mengikuti verifikasi otomatis.';end if;
  if data->'reset_access'='true'::jsonb and (data->>'target_status'='suspended' or (r.status<>'approved' and data->>'target_status'<>'active') or (r.access_suspended and data->>'target_status'<>'active')) then raise exception 'Aktifkan member sebelum reset akses.';end if;
  perform pg_catalog.pg_advisory_xact_lock(940621);
  if exists(select 1 from hajji_ticket_private.registrations x where x.id<>rid and ((hajji_ticket_private.normalize_phone(x.phone)=hajji_ticket_private.normalize_phone(data->>'phone') and hajji_ticket_private.normalize_phone(r.phone) is distinct from hajji_ticket_private.normalize_phone(data->>'phone')) or (nullif(lower(trim(coalesce(data->>'email',''))),'') is not null and lower(x.email)=lower(trim(data->>'email')) and lower(r.email) is distinct from lower(trim(data->>'email'))))) then raise exception 'Email atau WhatsApp sudah digunakan member lain.';end if;
  if data->>'program' is distinct from r.program and exists(select 1 from hajji_ticket_private.qris_orders where registration_id=rid and status in ('creating','pending') and not is_test) then raise exception 'Selesaikan transaksi QRIS aktif sebelum mengubah paket.';end if;
  update hajji_ticket_private.registrations set name=trim(data->>'name'),email=nullif(lower(trim(coalesce(data->>'email',''))),''),phone=hajji_ticket_private.normalize_phone(data->>'phone'),program=data->>'program',status=case when data->>'target_status'='active' then 'approved' else status end,approved=case when status<>'approved' and data->>'target_status'='active' then now() else approved end,approved_by=case when status<>'approved' and data->>'target_status'='active' then uid else approved_by end,access_suspended=case when data->>'target_status'='active' then false when data->>'target_status'='suspended' then true else access_suspended end where id=rid;
  if data->>'target_status'='suspended' or data->'reset_access'='true'::jsonb then
   update hajji_ticket_private.links set revoked=true where registration_id=rid and not revoked;
   update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(hajji_ticket_private.random_token()) where id=rid;
  end if;
  if (data->>'target_status'='active' and (r.status<>'approved' or r.access_suspended)) or data->'reset_access'='true'::jsonb then
   result=jsonb_build_object('href',hajji_ticket_private.issue_link(rid), 'affiliate_href',case when data->'single_link' is distinct from 'true'::jsonb then replace(hajji_ticket_private.issue_link(rid),'./index.html','./affiliate.html') else null end);
  end if;
 elsif op='edit' then
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if r.id is null then raise exception 'Pendaftar tidak ditemukan.';end if;
  if (data->>'updated_at')::timestamptz is distinct from r.updated_at then raise exception 'Data berubah. Muat ulang sebelum mengedit.';end if;
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or coalesce(data->>'phone','') !~ '^([+]?62|0)8[0-9]{7,12}$' or length(trim(coalesce(data->>'email','')))>150 or (coalesce(data->>'email','')<>'' and trim(data->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') or data->'access_suspended' is null or data->'access_suspended' not in ('true'::jsonb,'false'::jsonb) then raise exception 'Periksa nama, email, WhatsApp dan status member.';end if;
  if (data->>'access_suspended')::boolean is distinct from r.access_suspended and r.status<>'approved' then raise exception 'Verifikasi pembayaran sebelum mengubah status akses.';end if;
  update hajji_ticket_private.registrations set name=trim(data->>'name'),email=nullif(lower(trim(coalesce(data->>'email',''))),''),phone=data->>'phone',access_suspended=(data->>'access_suspended')::boolean where id=rid;
  if (data->>'access_suspended')::boolean and not r.access_suspended then
   update hajji_ticket_private.links set revoked=true where registration_id=rid and not revoked;
   update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(hajji_ticket_private.random_token()) where id=rid;
  end if;
 elsif op='delete' then
  if data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Konfirmasi penghapusan permanen diperlukan.';end if;
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if r.id is null then raise exception 'Pendaftar tidak ditemukan.';end if;
  if (data->>'updated_at')::timestamptz is distinct from r.updated_at then raise exception 'Data berubah. Muat ulang sebelum menghapus.';end if;
  if (r.status='approved' or r.approved is not null or r.bank_reference is not null or r.status='reported' or exists(select 1 from hajji_ticket_private.qris_orders where registration_id=rid and not is_test)) and data->'verified_payment_cleanup' is distinct from 'true'::jsonb then raise exception 'Konfirmasi bahwa data adalah tes atau pembayaran telah direkonsiliasi sebelum menghapus.';end if;
  if exists(select 1 from hajji_ticket_private.registrations where referrer_id=rid) and data->'confirmed_referral_cleanup' is distinct from 'true'::jsonb then raise exception 'Konfirmasi pelepasan relasi afiliasi sebelum menghapus.';end if;
  if coalesce(data->>'confirm_id','') is distinct from rid then raise exception 'Ketik ID pendaftaran yang benar untuk menghapus permanen.';end if;
  update hajji_ticket_private.registrations set referrer_id=null,referral_commission=0 where referrer_id=rid;
  delete from hajji_ticket_private.sessions s using hajji_ticket_private.links l where s.link_hash=l.token_hash and l.registration_id=rid;
  delete from hajji_ticket_private.links where registration_id=rid;
  delete from hajji_ticket_private.resume_tokens where registration_id=rid;
  delete from hajji_ticket_private.qris_orders where registration_id=rid;
  delete from hajji_ticket_private.audit where registration_id=rid;
  delete from hajji_ticket_private.registrations where id=rid;
  result=jsonb_build_object('deleted',true);
 elsif op='reset-link' then
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if r.id is null or r.status<>'approved' or r.access_suspended then raise exception 'Aktifkan tiket yang sudah lunas dahulu.';end if;
  update hajji_ticket_private.links set revoked=true where registration_id=rid and not revoked;
  update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(hajji_ticket_private.random_token()) where id=rid;
  result=jsonb_build_object('href',hajji_ticket_private.issue_link(rid), 'affiliate_href',case when data->'single_link' is distinct from 'true'::jsonb then replace(hajji_ticket_private.issue_link(rid),'./index.html','./affiliate.html') else null end);
 elsif op='resume-link' then
  if data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Verifikasi pemilik kontak terdaftar terlebih dahulu.';end if;
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if r.id is null or r.status not in ('pending','reported') or r.access_suspended then raise exception 'Tautan pemulihan hanya untuk tagihan belum lunas.';end if;
  update hajji_ticket_private.resume_tokens set used=true where registration_id=rid and not used;
  result=jsonb_build_object('href',hajji_ticket_private.new_resume_link(rid));
 elsif op='issue' then
  result=jsonb_build_object('href',hajji_ticket_private.issue_link(rid), 'affiliate_href',case when data->'single_link' is distinct from 'true'::jsonb then replace(hajji_ticket_private.issue_link(rid),'./index.html','./affiliate.html') else null end);
 elsif op='revoke' then
  update hajji_ticket_private.links set revoked=true where registration_id=rid and not revoked; get diagnostics n=row_count;result=jsonb_build_object('revoked',n);
 else raise exception 'Perintah tidak tersedia.'; end if;
 insert into hajji_ticket_private.audit(actor,action,registration_id) values(uid,op,case when op='delete' then null else rid end);
 return coalesce(result,jsonb_build_object('ok',true));
end $function$
;

CREATE OR REPLACE FUNCTION hajji_ticket_private.admin_crm(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
<<crm>>
declare
 uid uuid:=auth.uid(); rid text:=coalesce(data->>'id',''); kind text:=coalesce(data->>'kind','');
 today_wib date:=(now() at time zone 'Asia/Jakarta')::date;
 state text:=coalesce(data->>'status',''); query text:=left(coalesce(data->>'search',''),100);
 offs integer:=greatest(0,least(100000,coalesce((data->>'offset')::integer,0)));
 base jsonb; outcome text:=coalesce(data->>'outcome',''); notes text:=trim(coalesce(data->>'note',''));
 next_on date; req uuid; lead uuid; payment_state text; suspended boolean; linked text;
begin
 -- Consult the current server-side user's app_metadata, not a user-supplied claim.
 if uid is null or not exists(select 1 from auth.users where id=uid and raw_app_meta_data->>'manasik_superadmin'='true') then
  raise exception 'Akses superadmin diperlukan.' using errcode='42501';
 end if;
 if op='queue' then
  if state not in ('','pending','pending_new','pending_stale','reported','approved','suspended','kulwa','due') then raise exception 'Filter tidak valid.';end if;
  -- Existing member-list owns registration counts and payment configuration.
  base:=hajji_ticket_private.admin('member-list',jsonb_build_object('offset',0,'status','approved','search',query));
  return (
   with game_rows as (
     select gr.id,gr.created,gr.status,gr.access_suspended,
       h.created_at as last_at,h.outcome as last_outcome,h.next_follow_up_on as next_on,
       jsonb_build_object('id',gr.id,'name',gr.name,'phone',gr.phone,'email',gr.email,'program',gr.program,'avatar',gr.avatar,'status',gr.status,'amount',gr.amount,'discount',gr.discount,'referrer_id',gr.referrer_id,'referral_commission',gr.referral_commission,'payment_method',gr.payment_method,'transfer_destination',gr.transfer_destination,'reference',gr.reference,'bank_reference',gr.bank_reference,'created',gr.created,'claimed',gr.claimed,'approved',gr.approved,'access_suspended',gr.access_suspended,'updated_at',gr.updated_at,
        'referrer_name',(select rr.name from hajji_ticket_private.registrations rr where rr.id=gr.referrer_id),
        'manual_registration',(exists(select 1 from hajji_ticket_private.audit a where a.registration_id=gr.id and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test)),
        'delete_block_reason',case when gr.status='approved' or gr.approved is not null or gr.bank_reference is not null then 'paid' when exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test) then 'real_qris' when exists(select 1 from hajji_ticket_private.registrations child where child.referrer_id=gr.id) then 'referrals' else null end,
        'kind','game','kulwa_registered',exists(select 1 from hajji_ticket_private.kulwa_leads l where l.converted_registration_id=gr.id),
        'crm',jsonb_build_object('last_at',h.created_at,'outcome',h.outcome,'next_on',h.next_follow_up_on)) as entry
     from hajji_ticket_private.registrations gr
     left join lateral(select ch.created_at,ch.outcome,ch.next_follow_up_on from hajji_ticket_private.admin_contact_history ch where ch.registration_id=gr.id order by ch.created_at desc,ch.id desc limit 1) h on true
     where gr.program in ('hajj','umrah')
   ), leads as (
     select l.id::text as id,l.created_at as created,'lead'::text status,false as access_suspended,
       h.created_at as last_at,h.outcome as last_outcome,h.next_follow_up_on as next_on,
       jsonb_build_object('id',l.id,'name',l.name,'email',l.email,'phone',l.phone,'created',l.created_at,'referrer_id',l.affiliate_id,'source_code',l.source_code,'referrer_name',(select rr.name from hajji_ticket_private.registrations rr where rr.id=l.affiliate_id),'kind','kulwa','status','lead',
        'crm',jsonb_build_object('last_at',h.created_at,'outcome',h.outcome,'next_on',h.next_follow_up_on)) as entry
     from hajji_ticket_private.kulwa_leads l
     left join lateral(select ch.created_at,ch.outcome,ch.next_follow_up_on from hajji_ticket_private.admin_contact_history ch where ch.lead_id=l.id order by ch.created_at desc,ch.id desc limit 1) h on true
     where not exists(select 1 from hajji_ticket_private.registrations gr where gr.id=l.converted_registration_id)
   ), combined as (
     select * from game_rows union all select * from leads
   ), classified as (
     select c.*,
       c.status='pending' and not c.access_suspended and coalesce(c.last_outcome,'') not in ('dont_contact','not_interested','payment_claimed') as followable,
       c.status in ('lead','pending') and not c.access_suspended and coalesce(c.last_outcome,'') not in ('dont_contact','not_interested','payment_claimed') and coalesce(c.next_on<=today_wib,false) as due
     from combined c
   ), matched as (
     select c.*,
      case
        when c.status='reported' and not c.access_suspended then 0
        when coalesce(c.due,false) then 1
        when c.followable and c.created>=now()-interval '24 hours' then 2
        when c.followable and c.next_on is null then 3
        when c.followable then 4
        when c.status='pending' then 5
        when c.status='lead' then 6
        when c.status='approved' and not c.access_suspended then 7
        else 8 end as priority
     from classified c
     where (state='' or (state='suspended' and c.access_suspended) or (state=c.status and c.status<>'lead' and (c.status<>'approved' or not c.access_suspended))
       or (state='kulwa' and c.status='lead')
       or (state='pending_new' and c.followable and c.created>=now()-interval '24 hours')
       or (state='pending_stale' and c.followable and c.created<now()-interval '24 hours')
       or (state='due' and c.due))
       and (query='' or position(lower(query) in lower(coalesce(c.entry->>'name','')||' '||coalesce(c.entry->>'phone','')||' '||c.id||' '||coalesce(c.entry->>'email','')))>0)
   ), paged as (
     select m.*,row_number() over(order by m.priority,
       case when m.priority=1 then m.next_on end asc,
       case when m.priority in (0,2,3,4,5) then m.created end asc,
       case when m.priority in (6,7,8) then m.created end desc,m.id) as ordinal
     from matched m
   )
   select base||jsonb_build_object(
     'total',(select count(*) from matched),
     'rows',(select coalesce(jsonb_agg(p.entry order by p.ordinal),'[]'::jsonb) from paged p where p.ordinal>offs and p.ordinal<=offs+25),
     'crm_counts',jsonb_build_object(
        'pending_new',(select count(*) from classified c where c.followable and c.created>=now()-interval '24 hours'),
        'pending_stale',(select count(*) from classified c where c.followable and c.created<now()-interval '24 hours'),
        'due',(select count(*) from classified c where c.due),
        'reported',(select count(*) from classified c where c.status='reported' and not c.access_suspended),
        'kulwa',(select count(*) from classified c where c.status='lead')
     )
   )
  );
 end if;
 if op not in ('history','record') or kind not in ('game','kulwa') then raise exception 'Operasi CRM tidak valid.';end if;
 if kind='game' then
   select r.status,r.access_suspended into payment_state,suspended from hajji_ticket_private.registrations r where r.id=rid and r.program in ('hajj','umrah');
   if not found then raise exception 'Member tidak ditemukan.';end if;
 else
   if rid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Peserta KULWA tidak valid.';end if;
   lead:=rid::uuid;
   select l.converted_registration_id into linked from hajji_ticket_private.kulwa_leads l where l.id=lead;
   if not found then raise exception 'Peserta KULWA tidak ditemukan.';end if;
 end if;
 if op='record' then
  if data->'contact_confirmed' is distinct from 'true'::jsonb then raise exception 'Catat hanya interaksi yang benar-benar dilakukan.';end if;
  if kind='game' and (payment_state<>'pending' or suspended) then raise exception 'Pendaftaran tidak lagi menunggu pembayaran. Muat ulang.';end if;
  if kind='kulwa' and linked is not null then raise exception 'Peserta sudah menjadi pendaftar. Muat ulang.';end if;
  if kind='game' and data->>'contact_basis' is distinct from 'payment_support' or kind='kulwa' and data->>'contact_basis' is distinct from 'inbound_or_explicit_permission' then raise exception 'Dasar interaksi tidak valid.';end if;
  if outcome not in ('sent','replied','payment_issue','payment_claimed','not_interested','dont_contact') or (kind='kulwa' and outcome in ('payment_issue','payment_claimed')) or char_length(notes)>500 then raise exception 'Isi hasil atau catatan yang valid.';end if;
  if nullif(data->>'next_on','') is not null then
    if data->>'next_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Tanggal follow up tidak valid.';end if;
    next_on:=(data->>'next_on')::date;
    if next_on<today_wib or next_on>today_wib+365 or outcome in ('not_interested','dont_contact','payment_claimed') then raise exception 'Jadwal follow up tidak valid untuk hasil ini.';end if;
  end if;
  if coalesce(data->>'request_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'ID pencatatan tidak valid.';end if;
  req:=(data->>'request_id')::uuid;
  if exists(select 1 from hajji_ticket_private.admin_contact_history h where h.request_id=req and (h.registration_id is distinct from case when kind='game' then rid else null end or h.lead_id is distinct from lead)) then raise exception 'ID pencatatan telah digunakan.';end if;
  -- Serialize per recipient so opt-out cannot be overwritten by a racing record.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('admin-crm:'||kind||':'||rid,0));
  if kind='game' then
    select r.status,r.access_suspended into payment_state,suspended from hajji_ticket_private.registrations r where r.id=rid and r.program in ('hajj','umrah') for share;
    if not found or payment_state<>'pending' or suspended then raise exception 'Pendaftaran tidak lagi menunggu pembayaran. Muat ulang.';end if;
  else
    select l.converted_registration_id into linked from hajji_ticket_private.kulwa_leads l where l.id=lead for share;
    if not found or linked is not null then raise exception 'Peserta sudah berubah. Muat ulang.';end if;
  end if;
  if not exists(select 1 from hajji_ticket_private.admin_contact_history h where h.request_id=req) and
   (select h.outcome from hajji_ticket_private.admin_contact_history h where (kind='game' and h.registration_id=rid) or (kind='kulwa' and h.lead_id=lead) order by h.created_at desc,h.id desc limit 1) in ('dont_contact','not_interested','payment_claimed')
  then raise exception 'Kontak telah dihentikan atau menunggu pemeriksaan pembayaran. Tidak dapat mencatat follow up baru.';end if;
  insert into hajji_ticket_private.admin_contact_history(request_id,registration_id,lead_id,actor,outcome,note,next_follow_up_on,contact_basis)
   values(req,case when kind='game' then rid else null end,lead,uid,outcome,notes,next_on,data->>'contact_basis')
   on conflict(request_id) do nothing;
  if not exists(select 1 from hajji_ticket_private.admin_contact_history h where h.request_id=req and
    h.registration_id is not distinct from (case when kind='game' then rid else null end) and h.lead_id is not distinct from lead and
    h.outcome=crm.outcome and h.note=crm.notes and h.next_follow_up_on is not distinct from crm.next_on and h.contact_basis=(data->>'contact_basis'))
  then raise exception 'ID pencatatan telah digunakan untuk interaksi yang berbeda.';end if;
 end if;
 return jsonb_build_object('history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id desc),'[]'::jsonb) from (
   select c.id,c.created_at,c.outcome,c.note,c.next_follow_up_on,c.contact_basis from hajji_ticket_private.admin_contact_history c
   where (kind='game' and c.registration_id=rid) or (kind='kulwa' and c.lead_id=lead)
   order by c.created_at desc,c.id desc limit 30
 ) h));
end
$function$
;

CREATE OR REPLACE FUNCTION public.hajji_sales_dashboard_admin(p_days integer DEFAULT 7)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  ts timestamptz := statement_timestamp();
  start_ts timestamptz;
  result jsonb;
begin
  -- Same fresh server-side account authority as the existing ticket admin RPC.
  if uid is null or not exists (
    select 1 from auth.users u
    where u.id=uid and u.raw_app_meta_data->>'manasik_superadmin'='true'
  ) then
    raise exception 'Akses superadmin diperlukan.' using errcode='42501';
  end if;
  if p_days is null or p_days not in (1,7,30) then
    raise exception 'Periode harus 1, 7, atau 30 hari.' using errcode='22023';
  end if;
  -- Calendar dates including today's partial day, not rolling 24h/168h intervals.
  start_ts := (((ts at time zone 'Asia/Jakarta')::date - (p_days-1))::timestamp at time zone 'Asia/Jakarta');

  with registrations as (
    select count(*) filter (where r.created>=start_ts and r.created<=ts) as registrations,
      count(*) filter (where r.created>=start_ts and r.created<=ts and r.status='approved') as cohort_paid,
      count(*) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts) as approvals,
      coalesce(sum(r.amount) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts),0) as gross,
      count(*) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts and r.referrer_id is not null) as affiliate_approvals,
      count(distinct r.referrer_id) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts) as selling_affiliates,
      count(*) filter (where r.status='pending' and not r.access_suspended and r.created>=ts-interval '24 hours' and r.created<=ts) as pending_recent,
      count(*) filter (where r.status='pending' and not r.access_suspended and r.created<ts-interval '24 hours') as pending_older,
      coalesce(sum(r.amount) filter (where r.status='pending' and not r.access_suspended),0) as pending_amount,
      count(*) filter (where r.status='reported' and not r.access_suspended) as reported
    from hajji_ticket_private.registrations r
    where r.program in ('hajj','umrah')
  ), leads as (
    select count(*) as leads,
      count(*) filter (where r.id is not null) as linked,
      count(*) filter (where r.status='approved') as linked_paid,
      count(*) filter (where r.id is null and l.affiliate_contact_consent_at is not null) as unlinked_affiliate_consent
    from hajji_ticket_private.kulwa_leads l
    left join hajji_ticket_private.registrations r on r.id=l.converted_registration_id
    where l.created_at>=start_ts and l.created_at<=ts
  ), traffic as (
    select count(*) as visits,
      count(*) filter (where v.channel='game') as registration_visits,
      count(*) filter (where v.channel='kulwa') as kulwa_visits,
      count(distinct v.affiliate_id) as affiliate_links
    from hajji_ticket_private.affiliate_visits v
    where v.created_at>=start_ts and v.created_at<=ts
  ), publication as (
    select count(*) filter (where q.delivery_state='published') as published,
      count(*) filter (where q.delivery_state='failed') as failed,
      count(*) filter (where q.delivery_state='uncertain') as uncertain,
      count(*) filter (where q.delivery_state='cancelled') as cancelled,
      count(*) filter (where q.delivery_state='published' and q.platform='threads') as threads_published,
      count(*) filter (where q.delivery_state='failed' and q.platform='threads') as threads_failed,
      count(*) filter (where q.delivery_state='published' and q.platform='whatsapp') as whatsapp_published,
      count(*) filter (where q.delivery_state='failed' and q.platform='whatsapp') as whatsapp_failed
    from hajji_ticket_private.autojualan_plan q
    where q.schedule_at>=start_ts and q.schedule_at<=ts
  ), affiliate as (
    select count(*) filter(where r.status='approved') as active_affiliates, count(*) filter(where r.program='affiliate_only' and r.status='affiliate_only') as free_affiliates
    from hajji_ticket_private.affiliate_members a
    join hajji_ticket_private.registrations r on r.id=a.registration_id
    where a.active and a.approved_at is not null and r.status in ('approved','affiliate_only') and not r.access_suspended
  )
  select jsonb_build_object('days',p_days,'as_of',ts,'start_at',start_ts,
    'sales',to_jsonb(s),'kulwa',to_jsonb(k),'traffic',to_jsonb(t),
    'publication',to_jsonb(p),'affiliate',to_jsonb(a))
  into result from registrations s, leads k, traffic t, publication p, affiliate a;
  return result;
end;
$function$
;
-- Free affiliate enrollment is not a KULWA paid checkout conversion.
CREATE OR REPLACE FUNCTION hajji_ticket_private.kulwa_mark_conversion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.program='affiliate_only' then return new;end if;
 update hajji_ticket_private.kulwa_leads set converted_registration_id=new.id where email=lower(trim(coalesce(new.email,''))) and phone=hajji_ticket_private.normalize_phone(new.phone) and (affiliate_id is null or affiliate_id=new.referrer_id) and converted_registration_id is null;
 return new;
end $function$
;
COMMIT;
