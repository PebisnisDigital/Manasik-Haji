-- Admin-managed public Contest WhatsApp invite. Historic member and KULWA groups are untouched.
BEGIN;
ALTER TABLE hajji_ticket_private.referral_settings
 ADD COLUMN contest_group_url text DEFAULT 'https://chat.whatsapp.com/CtouosYgmMXJp8kB7ODjEY'
 CHECK (contest_group_url IS NULL OR contest_group_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$');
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
 return jsonb_build_object('enabled',cfg.enabled,'discount',cfg.discount,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'enabled',p.enabled) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p),'commission_percent',cfg.commission_percent,'free_commission_percent',cfg.free_commission_percent,'contest_group_url',cfg.contest_group_url,'payout_enabled',cfg.payout_enabled,'payout_minimum',cfg.payout_minimum,'payout_inbox',hajji_ticket_private.payout_inbox(null,true),'withdrawals',(select coalesce(jsonb_agg(to_jsonb(wr)||jsonb_build_object('name',r.name,'mine',wr.processed_by=u,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=wr.id)) order by wr.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals wr join hajji_ticket_private.registrations r on r.id=wr.registration_id),'members',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'contest_payout_verified',m.contest_identity_verified_at is not null,'affiliate_type',case when r.program='affiliate_only' and r.status='affiliate_only' then 'contest' when r.program in ('hajj','umrah') and r.status='approved' then 'paid' else null end,'name',r.name,'email',r.email,'phone',r.phone,'wallet',hajji_ticket_private.affiliate_wallet(r.id),'referrals',(select count(*) from hajji_ticket_private.registrations x where x.referrer_id=r.id),'code',m.code,'coupon_code',m.coupon_code,'parent_coupon_code',m.parent_coupon_code,'active',m.active,'requested_at',m.requested_at,'paid_referrals',(select count(*) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000),'earned',(select coalesce(sum(x.referral_commission),0) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000)) order by m.requested_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_members m join hajji_ticket_private.registrations r on r.id=m.registration_id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000));
end $function$
;
-- The only public data is a deliberately published, validated group invite.
CREATE OR REPLACE FUNCTION public.autojualan_contest_group()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 SELECT jsonb_build_object('url',(
   SELECT CASE WHEN contest_group_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$' THEN contest_group_url ELSE NULL END
   FROM hajji_ticket_private.referral_settings WHERE id
 ))
 $fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_group() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_group() TO anon;
NOTIFY pgrst,'reload schema';
COMMIT;
