-- Candidate: run after affiliate-only identity/status constraints and before opening registration.
-- No writes to orders, rates, wallets, aliases or payout records.
BEGIN;
ALTER TABLE hajji_ticket_private.referral_settings ADD COLUMN IF NOT EXISTS free_commission_percent integer
 CHECK (free_commission_percent BETWEEN 0 AND 50);
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_referral_eligible(rid text)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $fn$
SELECT EXISTS(SELECT 1 FROM hajji_ticket_private.registrations r WHERE r.id=rid AND NOT r.access_suspended AND
 ((r.program='affiliate_only' AND r.status='affiliate_only' AND r.amount=0) OR
  (r.program IN ('hajj','umrah') AND r.status='approved' AND r.amount>=1000)))
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_referral_eligible(text) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_owner(c text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select r.id from hajji_ticket_private.registrations r join hajji_ticket_private.affiliate_members m on m.registration_id=r.id where hajji_ticket_private.affiliate_referral_eligible(r.id) and m.active and m.approved_at is not null and (r.program<>'affiliate_only' or exists(select 1 from hajji_ticket_private.referral_settings where id and free_commission_percent is not null)) and (r.id=c or exists(select 1 from hajji_ticket_private.affiliate_aliases a where a.code=c and a.registration_id=r.id)) limit 1
$function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.quote_coupon(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare c text:=upper(trim(coalesce(code,''))); price integer; disc integer:=0; comm integer:=0; promo hajji_ticket_private.promo_coupons; cfg hajji_ticket_private.referral_settings; owner_id text; schedule jsonb; next_price integer; next_disc integer; rate integer;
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
   select case when r.program='affiliate_only' and r.status='affiliate_only' then cfg.free_commission_percent else cfg.commission_percent end into rate from hajji_ticket_private.registrations r where r.id=owner_id;
   if rate is null then raise exception 'Komisi Affiliate Kontes belum diatur.';end if;
   disc=case when promo.kind='percent' then price*promo.value/100 else promo.value end;comm=(price-disc)*rate/100;
  end if;
 end if;
 if disc<0 or price-disc<1000 then raise exception 'Kupon melebihi harga tiket minimum.';end if;
 next_price:=(schedule->>'next_price')::integer;
 if next_price is not null then
   next_disc:=case when c='' then 0 when promo.kind='percent' then next_price*promo.value/100 else promo.value end;
 end if;
 return jsonb_build_object('code',c,'amount',price-disc,'discount',disc,'commission',comm,'referrer_id',owner_id,'price_schedule',case when next_price is not null then jsonb_build_object('next_at',schedule->'next_at','next_amount',next_price-next_disc,'server_now',now()) else null end);
end $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_wallet(rid text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with earnings as (select coalesce(sum(referral_commission),0) as earned from hajji_ticket_private.registrations where referrer_id=rid and status='approved' and program in ('hajj','umrah') and amount>=1000),
 withdrawals as (select coalesce(sum(amount) filter(where status='paid'),0) paid,coalesce(sum(amount) filter(where status in ('pending','processing')),0) reserved from hajji_ticket_private.affiliate_withdrawals where registration_id=rid)
 select jsonb_build_object('earned',earned,'paid',paid,'reserved',reserved,'available',greatest(0,earned-paid-reserved),'shortfall',greatest(0,paid+reserved-earned)) from earnings cross join withdrawals
$function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.request_affiliate_withdrawal(rid text, data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
 declare cfg hajji_ticket_private.referral_settings; m hajji_ticket_private.affiliate_members; w hajji_ticket_private.affiliate_withdrawals; amt integer; key uuid; bank_name text; holder_name text; acct text;
 begin
 select * into m from hajji_ticket_private.affiliate_members where registration_id=rid for update;
 if m.approved_at is null or not hajji_ticket_private.affiliate_referral_eligible(rid) then raise exception 'Affiliate terverifikasi diperlukan.';end if;
 key=(data->>'request_id')::uuid;
 if key is null then raise exception 'ID pengajuan diperlukan.';end if;
 select * into w from hajji_ticket_private.affiliate_withdrawals where id=key;
 if found then if w.registration_id<>rid then raise exception 'ID pengajuan tidak valid.';end if;return;end if;
 select * into cfg from hajji_ticket_private.referral_settings where id;
 if not cfg.payout_enabled then raise exception 'Pencairan sedang ditutup.';end if;
 if coalesce(data->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'Nominal tidak valid.';end if;
 amt=(data->>'amount')::integer;bank_name=trim(coalesce(data->>'bank',''));holder_name=trim(coalesce(data->>'holder',''));acct=trim(coalesce(data->>'account',''));
 if length(bank_name) not between 2 and 40 or length(holder_name) not between 2 and 80 or acct !~ '^[0-9]{5,30}$' then raise exception 'Lengkapi rekening tujuan.';end if;
 if amt<cfg.payout_minimum or amt>(hajji_ticket_private.affiliate_wallet(rid)->>'available')::bigint then raise exception 'Nominal di bawah minimum atau saldo tidak cukup.';end if;
 insert into hajji_ticket_private.affiliate_withdrawals(id,registration_id,amount,bank,holder,account) values(key,rid,amt,bank_name,holder_name,acct);
 end $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.activate_paid_affiliate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF ((NEW.status='approved' AND NEW.program IN ('hajj','umrah') AND NEW.amount>=1000) OR (NEW.status='affiliate_only' AND NEW.program='affiliate_only' AND NEW.amount=0)) AND NOT NEW.access_suspended THEN
  INSERT INTO hajji_ticket_private.affiliate_members(registration_id,approved_at,active) VALUES(NEW.id,now(),true)
  ON CONFLICT(registration_id) DO UPDATE SET approved_at=excluded.approved_at,active=true WHERE hajji_ticket_private.affiliate_members.approved_at IS NULL;
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION hajji_ticket_private.referral_admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();cfg hajji_ticket_private.referral_settings; w hajji_ticket_private.affiliate_withdrawals; target_owner text; ref text; reason text;begin
 if u is null or not exists(select 1 from auth.users where id=u and raw_app_meta_data->>'manasik_superadmin'='true') then raise exception 'Akses superadmin diperlukan.' using errcode='42501';end if;
 if op='payout-proof-get' then
 return (select jsonb_build_object('proof',encode(p.image_bytes,'base64')) from hajji_ticket_private.affiliate_payout_proofs p join hajji_ticket_private.affiliate_withdrawals w on w.id=p.withdrawal_id where p.withdrawal_id=(data->>'id')::uuid and w.status='paid');
 elsif op='payout-notification-read' then
 if coalesce(data->>'through_id','') !~ '^[0-9]{1,18}$' then raise exception 'Notifikasi tidak valid.';end if;
 update hajji_ticket_private.affiliate_payout_events set admin_read_at=now() where status='pending' and id<=(data->>'through_id')::bigint and admin_read_at is null;
 elsif op='save' then
  if data ? 'free_commission_percent' and jsonb_typeof(data->'free_commission_percent') <> 'null' and (jsonb_typeof(data->'free_commission_percent') <> 'number' or coalesce(data->>'free_commission_percent','') !~ '^([0-9]|[1-4][0-9]|50)$') then raise exception using message = 'Komisi Affiliate Kontes harus bilangan 0–50%.';end if;
  
  update hajji_ticket_private.referral_settings set enabled=coalesce((data->>'enabled')::boolean,false),commission_percent=(data->>'commission_percent')::integer,free_commission_percent=case when data ? 'free_commission_percent' then (data->>'free_commission_percent')::integer else free_commission_percent end,payout_enabled=coalesce((data->>'payout_enabled')::boolean,payout_enabled),payout_minimum=coalesce((data->>'payout_minimum')::integer,payout_minimum) where id;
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
 return jsonb_build_object('enabled',cfg.enabled,'discount',cfg.discount,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'enabled',p.enabled) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p),'commission_percent',cfg.commission_percent,'free_commission_percent',cfg.free_commission_percent,'payout_enabled',cfg.payout_enabled,'payout_minimum',cfg.payout_minimum,'payout_inbox',hajji_ticket_private.payout_inbox(null,true),'withdrawals',(select coalesce(jsonb_agg(to_jsonb(wr)||jsonb_build_object('name',r.name,'mine',wr.processed_by=u,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=wr.id)) order by wr.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals wr join hajji_ticket_private.registrations r on r.id=wr.registration_id),'members',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'affiliate_type',case when r.program='affiliate_only' and r.status='affiliate_only' then 'contest' when r.program in ('hajj','umrah') and r.status='approved' then 'paid' else null end,'name',r.name,'email',r.email,'phone',r.phone,'wallet',hajji_ticket_private.affiliate_wallet(r.id),'referrals',(select count(*) from hajji_ticket_private.registrations x where x.referrer_id=r.id),'code',m.code,'coupon_code',m.coupon_code,'parent_coupon_code',m.parent_coupon_code,'active',m.active,'requested_at',m.requested_at,'paid_referrals',(select count(*) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000),'earned',(select coalesce(sum(x.referral_commission),0) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000)) order by m.requested_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_members m join hajji_ticket_private.registrations r on r.id=m.registration_id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000));
end $function$;
COMMIT;
