-- 50 JUTA direct contest invites: acquisition-only, not purchase attribution.
-- Existing registration.referrer_id, referral_commission, KULWA leads and payout
-- records stay unchanged. No existing identities are retroactively attributed.
BEGIN;
CREATE TABLE hajji_ticket_private.contest_invitation_attributions (
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 inviter_id text NOT NULL REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 referral_code text NOT NULL CHECK(referral_code~'^[A-Z0-9][A-Z0-9-]{2,29}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(registration_id<>inviter_id)
);
ALTER TABLE hajji_ticket_private.affiliate_aliases ADD CONSTRAINT affiliate_aliases_50juta_reserved CHECK(upper(code)<>'50JUTA');
CREATE INDEX contest_invitation_attributions_inviter_idx ON hajji_ticket_private.contest_invitation_attributions(inviter_id);
ALTER TABLE hajji_ticket_private.contest_invitation_attributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.contest_invitation_attributions FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_register(k text, ip text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cfg hajji_ticket_private.settings; mail text; pn text; nm text; raw_phone text; newsecret text; rid text; invite_code text; invite_owner text;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN
  RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501';
 END IF;
 -- Rate limit untrusted requests before inspecting eligibility or existence.
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('direct-ip:'||left(coalesce(ip,'unknown'),128)),10,interval '30 minutes') THEN RETURN jsonb_build_object('status','limited');END IF;
 IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR octet_length(data::text)>1024 THEN RETURN jsonb_build_object('status','denied');END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(data) as x(key) WHERE x.key NOT IN ('name','email','phone','referral_code')) OR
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
 -- Resolve attribution independently from payment/referrer_id. A stale or invalid
 -- promotional code never blocks a genuine fresh contest signup.
 IF jsonb_typeof(data->'referral_code')='string' THEN
  invite_code=upper(trim(data->>'referral_code'));
  IF invite_code~'^[A-Z0-9][A-Z0-9-]{2,29}$' AND EXISTS(SELECT 1 FROM hajji_ticket_private.referral_settings WHERE id AND enabled) THEN
   SELECT r.id INTO invite_owner FROM hajji_ticket_private.registrations r
   JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=r.id
   WHERE invite_code<>'50JUTA' AND hajji_ticket_private.affiliate_referral_eligible(r.id)
    AND m.active AND m.approved_at IS NOT NULL
    AND (r.id=invite_code OR EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_aliases a WHERE a.code=invite_code AND a.registration_id=r.id))
   LIMIT 1;
  END IF;
 END IF;
 rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));newsecret=hajji_ticket_private.random_token();
 BEGIN
  INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,status,amount,discount,referral_commission,affiliate_email_verified_at,affiliate_signup_method)
   VALUES(rid,hajji_ticket_private.hash(newsecret),nm,pn,mail,'affiliate_only','female','affiliate_only',0,0,0,NULL,'unverified_browser');
  IF invite_owner IS NOT NULL THEN
   INSERT INTO hajji_ticket_private.contest_invitation_attributions(registration_id,inviter_id,referral_code)
   VALUES(rid,invite_owner,invite_code);
  END IF;
 EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('status','denied');
 END;
 -- The existing affiliate trigger enrolls the role; no payment or conversion is generated.
 DELETE FROM hajji_ticket_private.affiliate_challenge_rate WHERE started<now()-interval '2 days';
 RETURN jsonb_build_object('status','created','secret',newsecret);
END $function$
;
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
   if alias_code !~ '^[A-Z0-9][A-Z0-9-]{2,29}$' or alias_code ~ '^HJ-' or lower(alias_code) in ('50juta','kontes','daftar-affiliate','member-area','uji-kota','bankkonten','index','checkout','affiliate','account','admin','studio','peserta','certificate-admin','voice-admin','verify','offline','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure','character-preview','api','assets','public') then raise exception 'Kode tidak valid atau dicadangkan.';end if;
   perform pg_catalog.pg_advisory_xact_lock(940622);
   if exists(select 1 from hajji_ticket_private.promo_coupons where code=alias_code) then raise exception 'Kode sudah digunakan.';end if;
   insert into hajji_ticket_private.affiliate_aliases(code,registration_id) values(alias_code,r.id) on conflict do nothing;
   if not exists(select 1 from hajji_ticket_private.affiliate_aliases where code=alias_code and registration_id=r.id) then raise exception 'Kode sudah digunakan affiliate lain.';end if;
   if data->>'kind'='coupon' then
    if not exists(select 1 from hajji_ticket_private.promo_coupons p where p.code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code,''))) and p.enabled) then raise exception 'Pilih kupon induk aktif.';end if;
    update hajji_ticket_private.affiliate_members set coupon_code=alias_code,parent_coupon_code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code))) where registration_id=r.id returning * into am; else update hajji_ticket_private.affiliate_members set code=alias_code where registration_id=r.id returning * into am;end if;
  end if;
  return jsonb_build_object('affiliate',jsonb_build_object('wallet',hajji_ticket_private.affiliate_wallet(r.id),'payout_inbox',hajji_ticket_private.payout_inbox(r.id,false),'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null and (r.program<>'affiliate_only' or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null))),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null and (r.program<>'affiliate_only' or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null)),'contest_identity_verified',case when r.program='affiliate_only' then (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null) else null end,'withdrawals',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'reference',w.reference,'note',w.note,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=w.id)) order by w.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals w where w.registration_id=r.id),'code',coalesce(am.code,r.id),'coupon_code',coalesce(am.coupon_code,am.code,r.id),'member_id',r.id,'member_name',r.name,'buyers',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created desc),'[]'::jsonb) from (select x.id,left(x.name,60) as name,x.program,x.status,x.amount,x.created,case when x.status='approved' then x.referral_commission else 0 end as commission from hajji_ticket_private.registrations x where x.referrer_id=r.id order by x.created desc limit 100)b),'requested',am.registration_id is not null,'eligible',coalesce(am.active and am.approved_at is not null,false) and (r.program<>'affiliate_only' or exists(select 1 from hajji_ticket_private.referral_settings where id and enabled and free_commission_percent is not null)),'parent_coupon_code',am.parent_coupon_code,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'discount',case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p where p.enabled),'discount',coalesce((select case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end from hajji_ticket_private.promo_coupons p where p.code=am.parent_coupon_code and p.enabled),0),'enabled',(select enabled and (r.program<>'affiliate_only' or free_commission_percent is not null) from hajji_ticket_private.referral_settings where id),'commission_percent',(select case when r.program='affiliate_only' then free_commission_percent else commission_percent end from hajji_ticket_private.referral_settings where id),'contest_enabled',coalesce(am.active and am.approved_at is not null,false) and hajji_ticket_private.affiliate_referral_eligible(r.id) and coalesce((select enabled from hajji_ticket_private.referral_settings where id),false),'contest_code',case when am.code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and am.code<>'50JUTA' and exists(select 1 from hajji_ticket_private.affiliate_aliases a where a.code=am.code and a.registration_id=r.id) then am.code else r.id end,'contest_invited',(select count(*) from hajji_ticket_private.contest_invitation_attributions where inviter_id=r.id),'referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved'),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')),'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',hajji_ticket_private.public_row(r),'memberAreaAccess',case when r.program='affiliate_only' then 'affiliate_only' else 'paid' end);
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
CREATE OR REPLACE FUNCTION hajji_ticket_private.referral_admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();cfg hajji_ticket_private.referral_settings; w hajji_ticket_private.affiliate_withdrawals; target_owner text; ref text; reason text;begin
 if u is null or not exists(select 1 from auth.users where id=u and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 if op='verify-contest-payout' then
  if data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Konfirmasi pemeriksaan identitas diperlukan.';end if;
  update hajji_ticket_private.affiliate_members m set contest_identity_verified_at=now(),contest_identity_verified_by=u
   where m.registration_id=data->>'id' and m.contest_identity_verified_at is null and exists(
    select 1 from hajji_ticket_private.registrations r where r.id=m.registration_id and r.program='affiliate_only' and r.status='affiliate_only' and not r.access_suspended);
  if not found then raise exception 'Identitas Affiliate Kontes tidak ditemukan atau sudah diverifikasi.';end if;
  insert into hajji_ticket_private.audit(actor,action,registration_id) values(u,'contest-payout-identity-verified',data->>'id');
 elsif op='payout-proof-get' then
 return (select jsonb_build_object('proof',encode(p.image_bytes,'base64')) from hajji_ticket_private.affiliate_payout_proofs p join hajji_ticket_private.affiliate_withdrawals w on w.id=p.withdrawal_id where p.withdrawal_id=(data->>'id')::uuid and w.status='paid');
 elsif op='payout-notification-read' then
 if coalesce(data->>'through_id','') !~ '^[0-9]{1,18}$' then raise exception 'Notifikasi tidak valid.';end if;
 update hajji_ticket_private.affiliate_payout_events set admin_read_at=now() where status='pending' and id<=(data->>'through_id')::bigint and admin_read_at is null;
 elsif op='save' then
  if data ? 'contest_group_url' then
   if jsonb_typeof(data->'contest_group_url') not in ('string','null') OR
    (nullif(trim(data->>'contest_group_url'),'') IS NOT NULL AND trim(data->>'contest_group_url') !~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$') then
     raise exception 'Masukkan tautan undangan Grup Kontes WhatsApp yang valid.';
   end if;
  end if;
  if data ? 'free_commission_percent' and jsonb_typeof(data->'free_commission_percent') <> 'null' and (jsonb_typeof(data->'free_commission_percent') <> 'number' or coalesce(data->>'free_commission_percent','') !~ '^([0-9]|[1-4][0-9]|50)$') then raise exception using message = 'Komisi Affiliate Kontes harus bilangan 0–50%.';end if;
  
  update hajji_ticket_private.referral_settings set enabled=coalesce((data->>'enabled')::boolean,false),commission_percent=(data->>'commission_percent')::integer,free_commission_percent=case when data ? 'free_commission_percent' then (data->>'free_commission_percent')::integer else free_commission_percent end,contest_group_url=case when data ? 'contest_group_url' then nullif(trim(data->>'contest_group_url'),'') else contest_group_url end,payout_enabled=coalesce((data->>'payout_enabled')::boolean,payout_enabled),payout_minimum=coalesce((data->>'payout_minimum')::integer,payout_minimum) where id;
  insert into hajji_ticket_private.audit(actor,action) values(u,'referral_settings');
 elsif op in ('approve','disable') then
  if not hajji_ticket_private.affiliate_referral_eligible(data->>'id') then raise exception 'Affiliate aktif diperlukan.';end if;
  update hajji_ticket_private.affiliate_members set active=(op='approve'),approved_at=case when op='approve' then coalesce(approved_at,now()) else approved_at end where registration_id=data->>'id';
  if not found then raise exception 'Pengajuan alumni tidak ditemukan.';end if;
  insert into hajji_ticket_private.audit(actor,action) values(u,'affiliate_'||op);

 elsif op='payout-record-manual' then
  declare rid text:=data->>'id'; key uuid; amt integer; bank_name text; holder_name text; acct text; proof_text text;
  begin
   if coalesce(data->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'Nominal tidak valid.'; end if;
   amt=(data->>'amount')::integer; key=(data->>'request_id')::uuid;
   bank_name=trim(coalesce(data->>'bank',''));holder_name=trim(coalesce(data->>'holder',''));acct=trim(coalesce(data->>'account',''));
   ref=lower(trim(coalesce(data->>'reference','')));proof_text=coalesce(data->>'proof','');
   if key is null or amt<=0 or length(bank_name) not between 2 and 40 or length(holder_name) not between 2 and 80 or acct !~ '^[0-9]{5,30}$' or length(ref) not between 4 and 120 then raise exception 'Lengkapi nominal, rekening dan referensi transfer.';end if;
   if length(proof_text) not between 44 and 349528 or proof_text !~ '^[A-Za-z0-9+/=]+$' then raise exception 'Bukti transfer JPEG wajib (maksimum 256 KB).';end if;
   perform 1 from hajji_ticket_private.affiliate_members where registration_id=rid for update;
   if not found then raise exception 'Affiliate tidak ditemukan.';end if;
   select * into w from hajji_ticket_private.affiliate_withdrawals where id=key;
   if found then
    if w.registration_id<>rid or w.amount<>amt or w.reference is distinct from ref or w.bank<>bank_name or w.holder<>holder_name or w.account<>acct or w.status<>'paid' then raise exception 'ID pencatatan sudah digunakan.';end if;
   else
    if amt>(hajji_ticket_private.affiliate_wallet(rid)->>'available')::bigint then raise exception 'Nominal melebihi saldo tersedia. Muat ulang data.';end if;
    if exists(select 1 from hajji_ticket_private.affiliate_withdrawals where status='paid' and lower(reference)=ref) then raise exception 'Referensi transfer sudah tercatat.';end if;
    insert into hajji_ticket_private.affiliate_withdrawals(id,registration_id,amount,bank,holder,account,status,processed_by,reference,note) values(key,rid,amt,bank_name,holder_name,acct,'paid',u,ref,'Transfer manual dicatat superadmin');
    insert into hajji_ticket_private.affiliate_payout_proofs(withdrawal_id,image_bytes,uploaded_by) values(key,decode(proof_text,'base64'),u);
    insert into hajji_ticket_private.audit(actor,action,registration_id) values(u,'payout-record-manual',rid);
   end if;
  end;

 elsif op='payout-record-quick' then
  declare rid text:=data->>'id'; key uuid; amt integer;
  begin
   if coalesce(data->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'Nominal tidak valid.';end if;
   amt=(data->>'amount')::integer;key=(data->>'request_id')::uuid;
   if key is null or amt<=0 then raise exception 'Nominal atau ID tidak valid.';end if;
   perform 1 from hajji_ticket_private.affiliate_members where registration_id=rid for update;
   if not found then raise exception 'Affiliate tidak ditemukan.';end if;
   select * into w from hajji_ticket_private.affiliate_withdrawals where id=key;
   if found then
    if w.registration_id<>rid or w.amount<>amt or w.status<>'paid' or not w.admin_quick_record then raise exception 'ID pencatatan sudah digunakan.';end if;
   else
    if amt>(hajji_ticket_private.affiliate_wallet(rid)->>'available')::bigint then raise exception 'Nominal melebihi saldo tersedia. Muat ulang data.';end if;
    insert into hajji_ticket_private.affiliate_withdrawals(id,registration_id,amount,bank,holder,account,status,processed_by,reference,note,admin_quick_record)
    values(key,rid,amt,null,null,null,'paid',u,'manual-'||key::text,'Pembayaran manual dikonfirmasi admin; rekening dan bukti transfer tidak dicatat.',true);
    insert into hajji_ticket_private.audit(actor,action,registration_id) values(u,'payout-record-quick',rid);
   end if;
  end;
 elsif op in ('payout-process','payout-paid','payout-reject') then
  select registration_id into target_owner from hajji_ticket_private.affiliate_withdrawals where id=(data->>'id')::uuid;
  if target_owner is null then raise exception 'Pengajuan tidak ditemukan.';end if;
  perform 1 from hajji_ticket_private.affiliate_members where registration_id=target_owner for update;
  select * into w from hajji_ticket_private.affiliate_withdrawals where id=(data->>'id')::uuid for update;
  if op='payout-process' then
   if w.status<>'pending' then raise exception 'Pengajuan sudah diproses.';end if;
   if (hajji_ticket_private.affiliate_wallet(target_owner)->>'shortfall')::bigint>0 then raise exception 'Saldo tidak mencukupi. Rekonsiliasi komisi dahulu.';end if;
   update hajji_ticket_private.affiliate_withdrawals set status='processing',processed_by=u,updated_at=now() where id=w.id;
  elsif op='payout-paid' then
   ref=lower(trim(coalesce(data->>'reference','')));
   if w.status<>'processing' or w.processed_by is distinct from u or length(ref) not between 4 and 120 then raise exception 'Harus diproses oleh admin yang sama dan memiliki referensi transfer.';end if;
   if length(coalesce(data->>'proof','')) not between 44 and 349528 or coalesce(data->>'proof','') !~ '^[A-Za-z0-9+/=]+$' then raise exception 'Bukti transfer JPEG wajib diunggah (maksimum 256 KB).';end if;
   insert into hajji_ticket_private.affiliate_payout_proofs(withdrawal_id,image_bytes,uploaded_by) values(w.id,decode(data->>'proof','base64'),u);
   update hajji_ticket_private.affiliate_withdrawals set status='paid',reference=ref,updated_at=now() where id=w.id;
  else
   reason=trim(coalesce(data->>'note',''));
   if w.status not in ('pending','processing') or (w.status='processing' and w.processed_by is distinct from u) or length(reason) not between 3 and 250 then raise exception 'Status atau alasan penolakan tidak valid.';end if;
   update hajji_ticket_private.affiliate_withdrawals set status='rejected',note=reason,processed_by=u,updated_at=now() where id=w.id;
  end if;
  insert into hajji_ticket_private.audit(actor,action) values(u,op);
 elsif op<>'get' then raise exception 'Perintah tidak valid.';end if;
 select * into cfg from hajji_ticket_private.referral_settings where id;
 return jsonb_build_object('enabled',cfg.enabled,'discount',cfg.discount,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'enabled',p.enabled) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p),'commission_percent',cfg.commission_percent,'free_commission_percent',cfg.free_commission_percent,'contest_group_url',cfg.contest_group_url,'payout_enabled',cfg.payout_enabled,'payout_minimum',cfg.payout_minimum,'payout_inbox',hajji_ticket_private.payout_inbox(null,true),'withdrawals',(select coalesce(jsonb_agg(to_jsonb(wr)||jsonb_build_object('name',r.name,'mine',wr.processed_by=u,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=wr.id)) order by wr.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals wr join hajji_ticket_private.registrations r on r.id=wr.registration_id),'members',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'contest_payout_verified',m.contest_identity_verified_at is not null,'affiliate_type',case when r.program='affiliate_only' and r.status='affiliate_only' then 'contest' when r.program in ('hajj','umrah') and r.status='approved' then 'paid' else null end,'name',r.name,'email',r.email,'phone',r.phone,'wallet',hajji_ticket_private.affiliate_wallet(r.id),'contest_invited',(select count(*) from hajji_ticket_private.contest_invitation_attributions where inviter_id=r.id),'referrals',(select count(*) from hajji_ticket_private.registrations x where x.referrer_id=r.id),'code',m.code,'coupon_code',m.coupon_code,'parent_coupon_code',m.parent_coupon_code,'active',m.active,'requested_at',m.requested_at,'paid_referrals',(select count(*) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000),'earned',(select coalesce(sum(x.referral_commission),0) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000)) order by m.requested_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_members m join hajji_ticket_private.registrations r on r.id=m.registration_id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000));
end $function$
;
NOTIFY pgrst,'reload schema';
COMMIT;
