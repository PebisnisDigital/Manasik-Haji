-- Direct contest registration (no email/WA assertion). Apply AFTER payout identity migration.
-- An unverified signup is an isolated browser bearer session, not a verified personal identity.
-- No existing paid record, commission ledger or payment amount is changed.
BEGIN;
ALTER TABLE hajji_ticket_private.registrations ADD COLUMN affiliate_signup_method text;
-- Preserve any previously email-verified contest identities; no paid rows acquire this marker.
UPDATE hajji_ticket_private.registrations SET affiliate_signup_method='email_verified'
 WHERE program='affiliate_only' AND affiliate_email_verified_at IS NOT NULL;
ALTER TABLE hajji_ticket_private.registrations
 DROP CONSTRAINT registrations_dynamic_amount_check,
 ADD CONSTRAINT registrations_dynamic_amount_check CHECK(
 (program IN ('hajj','umrah') AND status IN ('pending','reported','approved') AND affiliate_signup_method IS NULL AND affiliate_email_verified_at IS NULL AND amount BETWEEN 1000 AND 999999 AND discount>=0 AND amount+discount BETWEEN 10000 AND 999999)
 OR
 (program='affiliate_only' AND status='affiliate_only' AND amount=0 AND discount=0 AND referral_commission=0 AND referrer_id IS NULL AND coupon_code IS NULL AND payment_method IS NULL AND transfer_destination IS NULL AND reference IS NULL AND bank_reference IS NULL AND claimed IS NULL AND approved IS NULL AND approved_by IS NULL
 AND affiliate_signup_method IS NOT NULL
 AND ((affiliate_signup_method='email_verified' AND affiliate_email_verified_at IS NOT NULL) OR (affiliate_signup_method='unverified_browser' AND affiliate_email_verified_at IS NULL))
 AND email IS NOT NULL AND email=lower(trim(email)) AND email~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' AND phone~'^628[0-9]{7,12}$')
 );
-- Existing email challenge insertion compatibility. No browser claims email proof.
CREATE OR REPLACE FUNCTION hajji_ticket_private.assign_affiliate_signup_method()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $fn$
BEGIN
 IF NEW.program='affiliate_only' AND NEW.affiliate_signup_method IS NULL AND NEW.affiliate_email_verified_at IS NOT NULL THEN
  NEW.affiliate_signup_method:='email_verified';
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.assign_affiliate_signup_method() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER assign_affiliate_signup_method BEFORE INSERT ON hajji_ticket_private.registrations FOR EACH ROW EXECUTE FUNCTION hajji_ticket_private.assign_affiliate_signup_method();
CREATE OR REPLACE FUNCTION hajji_ticket_private.guard_affiliate_only_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF (OLD.program='affiliate_only' OR NEW.program='affiliate_only') AND
  (NEW.program IS DISTINCT FROM OLD.program OR NEW.status IS DISTINCT FROM OLD.status OR NEW.email IS DISTINCT FROM OLD.email OR NEW.phone IS DISTINCT FROM OLD.phone OR NEW.affiliate_email_verified_at IS DISTINCT FROM OLD.affiliate_email_verified_at OR NEW.affiliate_signup_method IS DISTINCT FROM OLD.affiliate_signup_method)
 THEN RAISE EXCEPTION 'Identitas Affiliate Kontes harus diverifikasi ulang; gunakan prosedur resmi.' USING errcode='42501'; END IF;
 RETURN NEW;
END $function$
;
-- Old email proof may continue to recover an email-verified contest account only.
-- Never rotate a direct browser account's secret through supplied email/phone fields.
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_confirm(k text, ip text, token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cfg hajji_ticket_private.settings; c hajji_ticket_private.affiliate_challenges; r hajji_ticket_private.registrations; newsecret text; rid text;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501'; END IF;
 IF token_hash IS NULL OR token_hash !~ '^[a-f0-9]{64}$' OR NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('verify-ip:'||coalesce(ip,'unknown')),30,interval '30 minutes') THEN RETURN jsonb_build_object('status','denied'); END IF;
 -- Share existing registration creation transaction lock before touching challenge/identity rows.
 PERFORM pg_catalog.pg_advisory_xact_lock(940621);
 DELETE FROM hajji_ticket_private.affiliate_challenges a WHERE a.token_hash=affiliate_confirm.token_hash AND a.expires>now() RETURNING * INTO c;
 IF c.token_hash IS NULL THEN RETURN jsonb_build_object('status','denied'); END IF;
 -- Exact registered email + WA only; never rebind identity or change paid row.
 SELECT * INTO r FROM hajji_ticket_private.registrations x WHERE lower(trim(x.email))=c.email AND hajji_ticket_private.normalize_phone(x.phone)=c.phone ORDER BY x.created LIMIT 1 FOR UPDATE;
 IF r.id IS NOT NULL THEN
   IF r.program<>'affiliate_only' OR r.status<>'affiliate_only' OR r.amount<>0 OR r.access_suspended IS DISTINCT FROM false OR r.affiliate_signup_method IS DISTINCT FROM 'email_verified' THEN RETURN jsonb_build_object('status','denied'); END IF;
   IF EXISTS(SELECT 1 FROM hajji_ticket_private.registrations x WHERE x.id<>r.id AND (lower(trim(x.email))=c.email OR hajji_ticket_private.normalize_phone(x.phone)=c.phone)) THEN RETURN jsonb_build_object('status','denied'); END IF;
   newsecret=hajji_ticket_private.random_token();
   UPDATE hajji_ticket_private.registrations SET secret_hash=hajji_ticket_private.hash(newsecret) WHERE id=r.id;
 ELSE
   IF hajji_ticket_private.possible_member(c.name,c.email,c.phone) THEN RETURN jsonb_build_object('status','denied'); END IF;
   rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)); newsecret=hajji_ticket_private.random_token();
   INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,status,amount,discount,referral_commission,affiliate_email_verified_at)
   VALUES(rid,hajji_ticket_private.hash(newsecret),c.name,c.phone,c.email,'affiliate_only','female','affiliate_only',0,0,0,now());
 END IF;
 DELETE FROM hajji_ticket_private.affiliate_challenges a WHERE a.email=c.email;
 RETURN jsonb_build_object('status','verified','secret',newsecret);
END $function$
;
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_register(k text, ip text, data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE cfg hajji_ticket_private.settings; mail text; pn text; nm text; raw_phone text; newsecret text; rid text;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN
  RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501';
 END IF;
 -- Rate limit untrusted requests before inspecting eligibility or existence.
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('direct-ip:'||left(coalesce(ip,'unknown'),128)),10,interval '30 minutes') THEN RETURN jsonb_build_object('status','limited');END IF;
 IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR octet_length(data::text)>1024 THEN RETURN jsonb_build_object('status','denied');END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(data) as x(key) WHERE x.key NOT IN ('name','email','phone')) OR
 jsonb_typeof(data->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(data->'email') IS DISTINCT FROM 'string' OR jsonb_typeof(data->'phone') IS DISTINCT FROM 'string' THEN
  RETURN jsonb_build_object('status','denied');
 END IF;
 nm=trim(data->>'name');mail=lower(trim(data->>'email'));raw_phone=trim(data->>'phone');pn=hajji_ticket_private.normalize_phone(raw_phone);
 IF length(nm) NOT BETWEEN 2 AND 60 OR nm~'[[:cntrl:]]' OR length(mail)>150 OR mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' OR raw_phone !~ '^([+]?62|0)8[0-9]{7,12}$' OR pn !~ '^628[0-9]{7,12}$' THEN
  RETURN jsonb_build_object('status','denied');
 END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('direct-email:'||mail),3,interval '1 hour') THEN RETURN jsonb_build_object('status','limited');END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('direct-phone:'||pn),3,interval '1 hour') THEN RETURN jsonb_build_object('status','limited');END IF;
 -- Same transaction lock as legacy paid checkout and email confirmation. Never
 -- resolve an unverified submission into any existing account or issue its cookie.
 PERFORM pg_catalog.pg_advisory_xact_lock(940621);
 IF hajji_ticket_private.possible_member(nm,mail,pn) THEN RETURN jsonb_build_object('status','denied');END IF;
 rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));newsecret=hajji_ticket_private.random_token();
 BEGIN
  INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,status,amount,discount,referral_commission,affiliate_email_verified_at,affiliate_signup_method)
   VALUES(rid,hajji_ticket_private.hash(newsecret),nm,pn,mail,'affiliate_only','female','affiliate_only',0,0,0,NULL,'unverified_browser');
 EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('status','denied');
 END;
 -- The existing affiliate trigger enrolls the role; no payment or conversion is generated.
 DELETE FROM hajji_ticket_private.affiliate_challenge_rate WHERE started<now()-interval '2 days';
 RETURN jsonb_build_object('status','created','secret',newsecret);
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_register(text,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.autojualan_affiliate_register(k text,ip text,data jsonb)
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$ SELECT hajji_ticket_private.affiliate_register(k,ip,data) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_affiliate_register(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_affiliate_register(text,text,jsonb),hajji_ticket_private.affiliate_register(text,text,jsonb) TO anon;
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
  -- Unverified contact details never authorize changing bank details or taking money.
  if op in ('affiliate-withdraw','affiliate-bank-save','affiliate-proof') then
   select * into am from hajji_ticket_private.affiliate_members where registration_id=r.id for update;
   if am.contest_identity_verified_at is null or am.contest_identity_verified_by is null then
    raise exception 'Verifikasi identitas pencairan oleh admin diperlukan.' using errcode='42501';
   end if;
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
  return jsonb_build_object('affiliate',jsonb_build_object('wallet',hajji_ticket_private.affiliate_wallet(r.id),'payout_inbox',hajji_ticket_private.payout_inbox(r.id,false),'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null and (r.program<>'affiliate_only' or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null))),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null and (r.program<>'affiliate_only' or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null)),'contest_identity_verified',case when r.program='affiliate_only' then (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null) else null end,'withdrawals',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'reference',w.reference,'note',w.note,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=w.id)) order by w.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals w where w.registration_id=r.id),'code',coalesce(am.code,r.id),'coupon_code',coalesce(am.coupon_code,am.code,r.id),'member_id',r.id,'member_name',r.name,'buyers',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created desc),'[]'::jsonb) from (select x.id,left(x.name,60) as name,x.program,x.status,x.amount,x.created,case when x.status='approved' then x.referral_commission else 0 end as commission from hajji_ticket_private.registrations x where x.referrer_id=r.id order by x.created desc limit 100)b),'requested',am.registration_id is not null,'eligible',coalesce(am.active and am.approved_at is not null,false) and (r.program<>'affiliate_only' or exists(select 1 from hajji_ticket_private.referral_settings where id and enabled and free_commission_percent is not null)),'parent_coupon_code',am.parent_coupon_code,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'discount',case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p where p.enabled),'discount',coalesce((select case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end from hajji_ticket_private.promo_coupons p where p.code=am.parent_coupon_code and p.enabled),0),'enabled',(select enabled and (r.program<>'affiliate_only' or free_commission_percent is not null) from hajji_ticket_private.referral_settings where id),'commission_percent',(select case when r.program='affiliate_only' then free_commission_percent else commission_percent end from hajji_ticket_private.referral_settings where id),'referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved'),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')),'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',hajji_ticket_private.public_row(r),'memberAreaAccess',case when r.program='affiliate_only' then 'affiliate_only' else 'paid' end);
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
NOTIFY pgrst,'reload schema';
COMMIT;
