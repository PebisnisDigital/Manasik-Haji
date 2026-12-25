-- Server-authoritative recurring price schedule. Initially OFF; old invoices are untouched.
CREATE TABLE IF NOT EXISTS hajji_ticket_private.price_schedule (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 enabled boolean NOT NULL DEFAULT false,
 step_amount integer NOT NULL DEFAULT 1000 CHECK(step_amount BETWEEN 1 AND 989999),
 cadence text NOT NULL DEFAULT 'day' CHECK(cadence IN ('day','week','month','year')),
 first_at timestamp without time zone,
 ceiling integer NOT NULL DEFAULT 999999 CHECK(ceiling BETWEEN 10000 AND 999999)
);
ALTER TABLE hajji_ticket_private.price_schedule ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.price_schedule FROM PUBLIC, anon, authenticated;
INSERT INTO hajji_ticket_private.price_schedule(id) VALUES(true) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION hajji_ticket_private.price_schedule_compute(p integer,onoff boolean,step_amount integer,cadence text,first_at timestamp,ceiling integer,instant timestamp)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO '' AS $$
DECLARE periods integer:=0; elapsed_months integer; unit interval; current_price integer:=p; next_at timestamp; next_price integer;
BEGIN
 IF onoff AND first_at IS NOT NULL AND step_amount>0 AND ceiling>p THEN
   unit:=CASE cadence WHEN 'day' THEN interval '1 day' WHEN 'week' THEN interval '7 days' WHEN 'month' THEN interval '1 month' WHEN 'year' THEN interval '1 year' END;
   IF instant>=first_at THEN
     IF cadence IN ('day','week') THEN
       periods:=floor(extract(epoch FROM instant-first_at)/(CASE cadence WHEN 'day' THEN 86400 ELSE 604800 END))::integer+1;
     ELSE
       elapsed_months:=(extract(year FROM instant)::integer-extract(year FROM first_at)::integer)*12+extract(month FROM instant)::integer-extract(month FROM first_at)::integer;
       periods:=elapsed_months/(CASE cadence WHEN 'year' THEN 12 ELSE 1 END);
       IF first_at+unit*periods>instant THEN periods:=periods-1; END IF;
       periods:=greatest(periods+1,0);
     END IF;
   END IF;
   current_price:=least(ceiling,p::bigint+step_amount::bigint*periods);
   IF current_price<ceiling THEN next_at:=first_at+unit*periods;next_price:=least(ceiling,current_price+step_amount);END IF;
 END IF;
 RETURN jsonb_build_object('price',current_price,'enabled',onoff,'step_amount',step_amount,'cadence',cadence,'first_at',first_at,'ceiling',ceiling,'next_at',next_at AT TIME ZONE 'Asia/Jakarta','next_price',next_price);
END $$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.price_schedule_state(p integer)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT hajji_ticket_private.price_schedule_compute(p,s.enabled,s.step_amount,s.cadence,s.first_at,s.ceiling,now() AT TIME ZONE 'Asia/Jakarta')
 FROM hajji_ticket_private.price_schedule s WHERE id
$$;
REVOKE ALL ON FUNCTION hajji_ticket_private.price_schedule_compute(integer,boolean,integer,text,timestamp,integer,timestamp) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION hajji_ticket_private.price_schedule_state(integer) FROM PUBLIC, anon, authenticated;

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
 if op not in ('get','create','report','magic-link','redeem','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read','affiliate-follow-up','lookup','resume','progress-get','progress-save','support-group') then raise exception 'Permintaan tidak valid.'; end if;
 if op not in ('get','progress-get','progress-save','support-group') then
  insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash(coalesce(ip,'unknown')))
  on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
  if n>60 then return jsonb_build_object('error','Terlalu banyak permintaan. Coba lagi nanti.'); end if;
 end if;
 if secret~'^[a-f0-9]{64}$' then
  select * into r from hajji_ticket_private.registrations where secret_hash=hajji_ticket_private.hash(secret);
  if r.id is null then select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.links l on l.registration_id=rr.id join hajji_ticket_private.sessions s on s.link_hash=l.token_hash where s.secret_hash=hajji_ticket_private.hash(secret) and not l.revoked and rr.status='approved' and not rr.access_suspended; end if;
 end if;
 if op='affiliate-proof' then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended then raise exception 'Tiket aktif diperlukan.' using errcode='42501';end if;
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
  if r.status is distinct from 'approved' or r.access_suspended then raise exception 'Tiket aktif diperlukan.';end if;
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
   if am.approved_at is null or not am.active then raise exception 'Affiliate belum aktif.';end if;
   alias_code=upper(trim(coalesce(data->>'code','')));
   if alias_code !~ '^[A-Z0-9][A-Z0-9-]{2,29}$' or alias_code ~ '^HJ-' or lower(alias_code) in ('bankkonten','index','checkout','affiliate','account','admin','studio','peserta','certificate-admin','voice-admin','verify','offline','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure','character-preview','api','assets','public') then raise exception 'Kode tidak valid atau dicadangkan.';end if;
   perform pg_catalog.pg_advisory_xact_lock(940622);
   if exists(select 1 from hajji_ticket_private.promo_coupons where code=alias_code) then raise exception 'Kode sudah digunakan.';end if;
   insert into hajji_ticket_private.affiliate_aliases(code,registration_id) values(alias_code,r.id) on conflict do nothing;
   if not exists(select 1 from hajji_ticket_private.affiliate_aliases where code=alias_code and registration_id=r.id) then raise exception 'Kode sudah digunakan affiliate lain.';end if;
   if data->>'kind'='coupon' then
    if not exists(select 1 from hajji_ticket_private.promo_coupons p where p.code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code,''))) and p.enabled) then raise exception 'Pilih kupon induk aktif.';end if;
    update hajji_ticket_private.affiliate_members set coupon_code=alias_code,parent_coupon_code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code))) where registration_id=r.id returning * into am; else update hajji_ticket_private.affiliate_members set code=alias_code where registration_id=r.id returning * into am;end if;
  end if;
  return jsonb_build_object('affiliate',jsonb_build_object('wallet',hajji_ticket_private.affiliate_wallet(r.id),'payout_inbox',hajji_ticket_private.payout_inbox(r.id,false),'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null,'withdrawals',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'reference',w.reference,'note',w.note,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=w.id)) order by w.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals w where w.registration_id=r.id),'code',coalesce(am.code,r.id),'coupon_code',coalesce(am.coupon_code,am.code,r.id),'member_id',r.id,'member_name',r.name,'buyers',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created desc),'[]'::jsonb) from (select x.id,left(x.name,60) as name,x.program,x.status,x.amount,x.created,case when x.status='approved' then x.referral_commission else 0 end as commission from hajji_ticket_private.registrations x where x.referrer_id=r.id order by x.created desc limit 100)b),'requested',am.registration_id is not null,'eligible',coalesce(am.active and am.approved_at is not null,false),'parent_coupon_code',am.parent_coupon_code,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'discount',case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p where p.enabled),'discount',coalesce((select case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end from hajji_ticket_private.promo_coupons p where p.code=am.parent_coupon_code and p.enabled),0),'enabled',(select enabled from hajji_ticket_private.referral_settings where id),'commission_percent',(select commission_percent from hajji_ticket_private.referral_settings where id),'referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved'),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')),'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',hajji_ticket_private.public_row(r));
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
 if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;
 if t is not null then result=result||jsonb_build_object('href',t); end if;
 if newsecret is not null then result=result||jsonb_build_object('secret',newsecret); end if;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r hajji_ticket_private.registrations; cfg hajji_ticket_private.settings; uid uuid:=auth.uid(); rid text:=data->>'id'; result jsonb; search text:=left(coalesce(data->>'search',''),100); state text:=coalesce(data->>'status',''); offs integer:=greatest(0,least(100000,coalesce((data->>'offset')::integer,0))); n integer; extras jsonb; item jsonb; coupon jsonb;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501'; end if;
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
  select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),'reported',count(*) filter(where status='reported'),'approved',count(*) filter(where status='approved' and not access_suspended),'revenue',coalesce(sum(amount) filter(where status='approved'),0)) into result from hajji_ticket_private.registrations;
  return (
   with game_rows as (
    select gr.id,gr.name,gr.phone,gr.email,gr.program,gr.avatar,gr.status,gr.amount,gr.discount,gr.referrer_id,gr.referral_commission,gr.payment_method,gr.transfer_destination,gr.reference,gr.bank_reference,gr.created,gr.claimed,gr.approved,gr.access_suspended,gr.updated_at,
    (select rr.name from hajji_ticket_private.registrations rr where rr.id=gr.referrer_id) as referrer_name,
    (exists(select 1 from hajji_ticket_private.audit a where a.registration_id=gr.id and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test)) as manual_registration,
    case when gr.status='approved' or gr.approved is not null or gr.bank_reference is not null then 'paid' when exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test) then 'real_qris' when exists(select 1 from hajji_ticket_private.registrations child where child.referrer_id=gr.id) then 'referrals' else null end as delete_block_reason,
    'game'::text as kind,exists(select 1 from hajji_ticket_private.kulwa_leads l where l.converted_registration_id=gr.id) as kulwa_registered
    from hajji_ticket_private.registrations gr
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
  select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),'reported',count(*) filter(where status='reported'),'approved',count(*) filter(where status='approved' and not access_suspended),'revenue',coalesce(sum(amount) filter(where status='approved'),0)) into result from hajji_ticket_private.registrations;
  return jsonb_build_object('summary',result,'settings',jsonb_build_object('enabled',cfg.enabled,'bank',cfg.bank,'account',cfg.account,'holder',cfg.holder,'extra_banks',cfg.extra_banks),'total', (select count(*) from hajji_ticket_private.registrations where (state='' or (state='suspended' and access_suspended) or (state=status and (state<>'approved' or not access_suspended))) and (search='' or position(lower(search) in lower(name||' '||phone||' '||id||' '||coalesce(email,'')))>0)), 'rows',(select coalesce(jsonb_agg(to_jsonb(t) order by t.created desc),'[]'::jsonb) from (select id,name,phone,email,program,avatar,status,amount,discount,referrer_id,referral_commission,payment_method,transfer_destination,reference,bank_reference,created,claimed,approved,access_suspended,updated_at,(select name from hajji_ticket_private.registrations ref where ref.id=registrations.referrer_id) as referrer_name,(exists(select 1 from hajji_ticket_private.audit a where a.registration_id=registrations.id and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=registrations.id and not q.is_test)) as manual_registration,case when status='approved' or approved is not null or bank_reference is not null then 'paid' when exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=registrations.id and not q.is_test) then 'real_qris' when exists(select 1 from hajji_ticket_private.registrations child where child.referrer_id=registrations.id) then 'referrals' else null end as delete_block_reason from hajji_ticket_private.registrations where (state='' or (state='suspended' and access_suspended) or (state=status and (state<>'approved' or not access_suspended))) and (search='' or position(lower(search) in lower(name||' '||phone||' '||id||' '||coalesce(email,'')))>0) order by created desc,id limit 25 offset offs)t));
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
end $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.quote_coupon(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare c text:=upper(trim(coalesce(code,''))); price integer; disc integer:=0; comm integer:=0; promo hajji_ticket_private.promo_coupons; cfg hajji_ticket_private.referral_settings; owner_id text; schedule jsonb; next_price integer; next_disc integer;
begin
 select hajji_ticket_private.price_schedule_state(ticket_price) into schedule from hajji_ticket_private.settings where id;
 price:=(schedule->>'price')::integer;
 if c<>'' then
  select * into promo from hajji_ticket_private.promo_coupons p where p.code=c;
  if found then
   if not promo.enabled then raise exception 'Kode kupon tidak aktif atau tidak valid.';end if;
   disc=case when promo.kind='percent' then price*promo.value/100 else promo.value end;
  else
   select * into cfg from hajji_ticket_private.referral_settings where id;
   owner_id=hajji_ticket_private.affiliate_owner(c);
   if not cfg.enabled or owner_id is null then raise exception 'Kode kupon tidak aktif atau tidak valid.';end if;
   select p.* into promo from hajji_ticket_private.affiliate_members m join hajji_ticket_private.promo_coupons p on p.code=m.parent_coupon_code where m.registration_id=owner_id and p.enabled;
   if not found then raise exception 'Kupon induk affiliate tidak aktif. Pilih kupon induk yang tersedia.';end if;
   disc=case when promo.kind='percent' then price*promo.value/100 else promo.value end;comm=(price-disc)*cfg.commission_percent/100;
  end if;
 end if;
 if disc<0 or price-disc<1000 then raise exception 'Kupon melebihi harga tiket minimum.';end if;
 next_price:=(schedule->>'next_price')::integer;
 if next_price is not null then
   next_disc:=case when c='' then 0 when promo.kind='percent' then next_price*promo.value/100 else promo.value end;
 end if;
 return jsonb_build_object('code',c,'amount',price-disc,'discount',disc,'commission',comm,'referrer_id',owner_id,'price_schedule',case when next_price is not null then jsonb_build_object('next_at',schedule->'next_at','next_amount',next_price-next_disc,'server_now',now()) else null end);
end $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.pricing_admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); price integer; c text:=upper(trim(coalesce(data->>'code',''))); typ text:=data->>'kind'; v integer; active boolean; base integer; schedule jsonb; start_at timestamp; v_cadence text; v_ceiling integer; increment integer;
begin
 if u is null or not exists(select 1 from auth.users where id=u and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 select ticket_price into base from hajji_ticket_private.settings where id for update;
 schedule:=hajji_ticket_private.price_schedule_state(base);price:=(schedule->>'price')::integer;
 if op='pricing-save' then
  price=(data->>'price')::integer;
  if price is null or price not between 10000 and 999999 then raise exception 'Harga harus Rp10.000–Rp999.999.';end if;
  if exists(select 1 from hajji_ticket_private.promo_coupons where enabled and kind='fixed' and value>price-1000) then raise exception 'Nonaktifkan atau kecilkan kupon nominal yang melebihi harga baru.';end if;
  update hajji_ticket_private.settings set ticket_price=price where id;
  update hajji_ticket_private.price_schedule set enabled=false where id;
 elsif op='price-schedule-save' then
  increment:=(data->>'step_amount')::integer;v_cadence:=data->>'cadence';v_ceiling:=(data->>'ceiling')::integer;
  if coalesce(data->>'first_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then raise exception 'Isi tanggal dan jam mulai (WIB).';end if;
  start_at:=(data->>'first_at')::timestamp;
  if increment is null or increment not between 1 and 989999 or v_cadence is null or v_cadence not in ('day','week','month','year') or v_ceiling is null or v_ceiling<=price or v_ceiling>999999 or start_at<=(now() AT TIME ZONE 'Asia/Jakarta') or start_at>(now() AT TIME ZONE 'Asia/Jakarta')+interval '10 years' then raise exception 'Periksa jadwal, nominal kenaikan, dan batas harga (maks. Rp999.999).';end if;
  update hajji_ticket_private.settings set ticket_price=price where id;
  update hajji_ticket_private.price_schedule set enabled=true,step_amount=increment,cadence=v_cadence,first_at=start_at,ceiling=v_ceiling where id;
 elsif op='price-schedule-stop' then
  update hajji_ticket_private.settings set ticket_price=price where id;
  update hajji_ticket_private.price_schedule set enabled=false where id;
 elsif op='coupon-save' then
  v=(data->>'value')::integer;active=(data->>'enabled')::boolean;
  if c !~ '^[A-Z0-9_-]{2,30}$' or c like 'HJ-%' or typ not in ('fixed','percent') or typ is null or v is null or v<=0 or active is null or (typ='percent' and v>90) or (typ='fixed' and (v>998999 or (active and v>price-1000))) then raise exception 'Kode atau nominal diskon tidak valid. Minimal pembayaran Rp1.000.';end if;
  perform pg_catalog.pg_advisory_xact_lock(940622);
  if exists(select 1 from hajji_ticket_private.affiliate_aliases a where a.code=c) then raise exception 'Kode sudah digunakan affiliate.';end if;
  insert into hajji_ticket_private.promo_coupons(code,kind,value,enabled) values(c,typ,v,active) on conflict(code) do update set kind=excluded.kind,value=excluded.value,enabled=excluded.enabled,updated_at=now();
 elsif op='coupon-remove' then
  if c='MAUHAJJI' then raise exception 'Kupon misi MAUHAJJI hanya dapat dinonaktifkan.';end if;
  delete from hajji_ticket_private.promo_coupons where code=c;
 elsif op<>'pricing-get' then raise exception 'Perintah tidak valid.';end if;
 if op<>'pricing-get' then insert into hajji_ticket_private.audit(actor,action) values(u,op);end if;
 return jsonb_build_object('price',price,'schedule',hajji_ticket_private.price_schedule_state((select ticket_price from hajji_ticket_private.settings where id)),'coupons',(select coalesce(jsonb_agg(to_jsonb(p) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p));
end $function$;

