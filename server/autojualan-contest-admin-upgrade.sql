-- Manual paid upgrade of an existing enrolled affiliate; no new registration.
-- All money is confirmed by a superadmin against the bank transaction.
CREATE TABLE hajji_ticket_private.contest_admin_upgrades (
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 approved_by uuid NOT NULL,
 checkout_tx xid8 NOT NULL DEFAULT pg_current_xact_id(),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE hajji_ticket_private.contest_admin_upgrades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.contest_admin_upgrades FROM PUBLIC,anon,authenticated;
-- The existing free->pending guard permits a same-account conversion only in
-- the current purchase transaction. Allow the new admin marker without
-- disabling or weakening any other condition.
DO $patch$
DECLARE src text:=pg_get_functiondef('hajji_ticket_private.guard_affiliate_only_identity()'::regprocedure);
 marker text:=$m$   SELECT 1 FROM hajji_ticket_private.contest_guest_invoices i WHERE i.registration_id=OLD.id AND i.checkout_tx=pg_current_xact_id() AND i.invoice_until=NEW.checkout_expires_at))$m$;
BEGIN
 IF md5(src)<>'2793c8f11f3d8422d4b1162f46d8c139' OR strpos(src,marker)=0 THEN RAISE EXCEPTION 'Unexpected contest identity guard version'; END IF;
 EXECUTE replace(src,marker,$m$   SELECT 1 FROM hajji_ticket_private.contest_guest_invoices i WHERE i.registration_id=OLD.id AND i.checkout_tx=pg_current_xact_id() AND i.invoice_until=NEW.checkout_expires_at) OR EXISTS(
   SELECT 1 FROM hajji_ticket_private.contest_admin_upgrades a WHERE a.registration_id=OLD.id AND a.checkout_tx=pg_current_xact_id() AND a.approved_by=auth.uid()))$m$);
END $patch$;

CREATE FUNCTION hajji_ticket_private.contest_upgrade_admin(op text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE u uuid:=auth.uid(); r hajji_ticket_private.registrations; cfg hajji_ticket_private.settings;
 rid text:=data->>'id'; code text:=upper(trim(coalesce(data->>'coupon',''))); offer jsonb; first_inviter text;
 existing_invoice boolean; bank jsonb; banks jsonb; ref text;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=u AND raw_app_meta_data->>'manasik_superadmin'='true') THEN
  RAISE EXCEPTION 'Akses superadmin diperlukan.' USING errcode='42501';
 END IF;
 IF op IS NULL OR op NOT IN ('quote','confirm') OR jsonb_typeof(data) IS DISTINCT FROM 'object'
   OR octet_length(data::text)>2048 OR coalesce(rid,'') !~ '^HJ-[A-F0-9]{12}$'
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(data) z(key) WHERE key NOT IN ('id','coupon','amount','discount','commission','self_commission','updated_at','bank_id','bank_reference','confirmed'))
   OR length(code)>30 OR (code<>'' AND code !~ '^[A-Z0-9_-]{2,30}$') THEN
  RAISE EXCEPTION 'Periksa data upgrade.';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(940621);
 SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=rid FOR UPDATE;
 IF r.id IS NULL OR r.access_suspended OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments e WHERE e.registration_id=rid)
  OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=rid AND m.active AND m.approved_at IS NOT NULL)
  OR NOT hajji_ticket_private.contest_free_access(rid) THEN
  RAISE EXCEPTION 'Peserta Kontes tidak aktif atau sudah menjadi member berbayar. Muat ulang data.';
 END IF;
 existing_invoice:=r.program IN ('hajj','umrah') AND r.status IN ('pending','reported');
 IF EXISTS(SELECT 1 FROM hajji_ticket_private.qris_orders q WHERE q.registration_id=rid AND NOT q.is_test)
  OR (existing_invoice AND r.payment_method IS DISTINCT FROM 'transfer') THEN
  RAISE EXCEPTION 'Tagihan QRIS harus diperiksa melalui menu Member. Jangan ACC manual.';
 END IF;
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id FOR SHARE;
 IF existing_invoice THEN
  IF r.approved IS NOT NULL OR r.bank_reference IS NOT NULL THEN RAISE EXCEPTION 'Tagihan sudah memiliki catatan pembayaran. Periksa menu Member.'; END IF;
  IF r.checkout_expires_at IS NOT NULL AND hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) AND r.status<>'pending' THEN RAISE EXCEPTION 'Periksa tagihan kedaluwarsa di menu Member.'; END IF;
  offer:=jsonb_build_object('code',coalesce(r.coupon_code,''),'amount',r.amount,'discount',r.discount,'commission',r.referral_commission,'self_commission',coalesce((SELECT p.self_commission FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=rid),0),'referrer_id',r.referrer_id);
  banks:='[]'::jsonb;
 ELSE
  IF r.program<>'affiliate_only' OR r.status<>'affiliate_only' OR r.amount<>0 OR EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=rid) THEN
   RAISE EXCEPTION 'Peserta sudah memiliki transaksi upgrade. Periksa menu Member.';
  END IF;
  SELECT a.inviter_id INTO first_inviter FROM hajji_ticket_private.contest_invitation_attributions a WHERE a.registration_id=rid;
  offer:=hajji_ticket_private.contest_upgrade_awards(rid,hajji_ticket_private.quote_coupon(code),first_inviter);
  banks:=hajji_ticket_private.bank_options(cfg);
  IF jsonb_array_length(banks)=0 THEN RAISE EXCEPTION 'Aktifkan rekening transfer di Pengaturan pembayaran terlebih dahulu.'; END IF;
 END IF;
 IF op='quote' THEN
  RETURN offer||jsonb_build_object('ok',true,'id',rid,'updated_at',r.updated_at,'existing_invoice',existing_invoice,'bank_options',banks,'bank_label',r.transfer_destination->>'bank',
   'referrer_name',(SELECT name FROM hajji_ticket_private.registrations WHERE id=offer->>'referrer_id'));
 END IF;
 ref:=lower(trim(coalesce(data->>'bank_reference','')));
 IF data->'confirmed' IS DISTINCT FROM 'true'::jsonb OR length(ref) NOT BETWEEN 4 AND 120 OR ref~'[[:cntrl:]]'
  OR (data->>'updated_at')::timestamptz IS DISTINCT FROM r.updated_at
  OR data->'amount' IS DISTINCT FROM offer->'amount'
  OR data->'discount' IS DISTINCT FROM offer->'discount'
  OR data->'commission' IS DISTINCT FROM offer->'commission'
  OR data->'self_commission' IS DISTINCT FROM offer->'self_commission' THEN
  RAISE EXCEPTION 'Konfirmasi penerimaan pembayaran dan muat ulang nominal/komisi sebelum ACC.';
 END IF;
 IF EXISTS(SELECT 1 FROM hajji_ticket_private.registrations rr WHERE rr.bank_reference=ref) THEN RAISE EXCEPTION 'Referensi pembayaran sudah digunakan.'; END IF;
 -- A marker is inserted only in the same transaction as actual approval.
 INSERT INTO hajji_ticket_private.contest_admin_upgrades(registration_id,approved_by) VALUES(rid,u);
 IF NOT existing_invoice THEN
  SELECT value INTO bank FROM jsonb_array_elements(banks) WHERE value->>'id'=data->>'bank_id';
  IF bank IS NULL THEN RAISE EXCEPTION 'Pilih rekening yang menerima pembayaran.'; END IF;
  INSERT INTO hajji_ticket_private.contest_purchases(registration_id,signup_method,email_verified_at,enrolled_at,upgrade_commission_policy,locked_inviter_id,self_commission,self_base_amount)
   VALUES(rid,r.affiliate_signup_method,r.affiliate_email_verified_at,r.created,true,first_inviter,(offer->>'self_commission')::int,(offer->>'amount')::int);
  -- A legacy registration bearer is retained only when it has not been fenced
  -- off by magic-link issuance/revocation. A fenced bearer must never regain access.
  UPDATE hajji_ticket_private.registrations SET program='hajj',status='pending',
   secret_hash=CASE WHEN EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required m WHERE m.registration_id=rid)
    THEN hajji_ticket_private.hash(hajji_ticket_private.random_token()) ELSE secret_hash END,
   affiliate_signup_method=NULL,affiliate_email_verified_at=NULL,created=statement_timestamp(),
   checkout_expires_at=statement_timestamp()+make_interval(mins=>greatest(1,cfg.checkout_minutes)),
   payment_method='transfer',transfer_destination=bank,amount=(offer->>'amount')::int,discount=(offer->>'discount')::int,
   coupon_code=nullif(offer->>'code',''),referrer_id=offer->>'referrer_id',referral_commission=(offer->>'commission')::int
   WHERE id=rid RETURNING * INTO r;
 END IF;
 -- Reuse the established bank reconciliation approval, unique reference,
 -- updated_at and late-payment rules. Both updates commit atomically.
 PERFORM hajji_ticket_private.admin('approve',jsonb_build_object('id',rid,'amount',r.amount,'confirmed',true,'bank_reference',ref,'updated_at',r.updated_at,'late_payment_confirmed',true));
 SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=rid;
 IF r.status IS DISTINCT FROM 'approved' OR r.access_suspended OR r.bank_reference IS DISTINCT FROM ref THEN
  RAISE EXCEPTION 'Upgrade belum terkonfirmasi.';
 END IF;
 INSERT INTO hajji_ticket_private.audit(actor,action,registration_id) VALUES(u,'contest-admin-upgrade',rid);
 RETURN jsonb_build_object('ok',true,'id',rid,'status','approved','affiliate_type','paid','amount',r.amount,'commission',r.referral_commission,'self_commission',offer->'self_commission');
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_upgrade_admin(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.autojualan_contest_upgrade_admin(op text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$ SELECT hajji_ticket_private.contest_upgrade_admin(op,data) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_upgrade_admin(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_upgrade_admin(text,jsonb),hajji_ticket_private.contest_upgrade_admin(text,jsonb) TO authenticated;

-- Only a still-valid and non-revoked contest session, for this exact account
-- manually upgraded and paid, can obtain a fresh paid session. A guest
-- invoice, email/phone, URL flag or expired/revoked token cannot exchange.
CREATE FUNCTION hajji_ticket_private.contest_admin_upgrade_resume(k text,secret text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE r hajji_ticket_private.registrations; source text; bound text; fresh text; result jsonb; cap_hash text;
BEGIN
 SELECT gateway_hash INTO cap_hash FROM hajji_ticket_private.settings WHERE id;
 IF coalesce(cap_hash,'')='' OR length(coalesce(k,''))<>64 OR hajji_ticket_private.hash(k)<>cap_hash
  OR coalesce(secret,'') !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT rr.* INTO r FROM hajji_ticket_private.contest_admin_magic_sessions s
 JOIN hajji_ticket_private.contest_admin_magic_links c ON c.token_hash=s.link_hash
 JOIN hajji_ticket_private.registrations rr ON rr.id=c.registration_id
 JOIN hajji_ticket_private.contest_admin_upgrades a ON a.registration_id=rr.id
 WHERE s.secret_hash=hajji_ticket_private.hash(secret) AND s.expires_at>now() AND NOT c.revoked
 AND rr.status='approved' AND rr.program IN ('hajj','umrah') AND NOT rr.access_suspended
 FOR UPDATE OF rr;
 IF r.id IS NULL THEN RETURN NULL; END IF;
 -- Recheck after lock, including paid-link revocation/reset.
 SELECT c.token_hash,p.token_hash INTO source,bound FROM hajji_ticket_private.contest_admin_magic_sessions s
 JOIN hajji_ticket_private.contest_admin_magic_links c ON c.token_hash=s.link_hash
 JOIN hajji_ticket_private.links p ON p.registration_id=c.registration_id AND p.token_hash=hajji_ticket_private.hash('contest-paid:'||c.token_hash)
 JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=c.registration_id
 WHERE c.registration_id=r.id AND s.secret_hash=hajji_ticket_private.hash(secret)
 AND s.expires_at>now() AND NOT c.revoked AND NOT p.revoked AND m.active AND m.approved_at IS NOT NULL
 FOR UPDATE OF s,c,p;
 IF source IS NULL OR bound IS NULL THEN RETURN NULL; END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('admin-upgrade-resume:'||secret),12,interval '10 minutes') THEN RETURN NULL; END IF;
 fresh:=hajji_ticket_private.random_token();
 INSERT INTO hajji_ticket_private.sessions(secret_hash,link_hash) VALUES(hajji_ticket_private.hash(fresh),bound);
 result:=hajji_ticket_private.gateway(k,'get',fresh,'admin-upgrade-resume','{}');
 IF result->>'memberAreaAccess' IS DISTINCT FROM 'paid' OR result#>>'{registration,id}' IS DISTINCT FROM r.id
  OR result#>>'{registration,status}' IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'Akses upgrade belum tersedia.'; END IF;
 -- Retain a short, non-extendable grace period for parallel browser checks
 -- and lost responses. Every paid session remains bound to the revocable link.
 UPDATE hajji_ticket_private.contest_admin_magic_sessions SET expires_at=least(expires_at,now()+interval '5 minutes')
 WHERE secret_hash=hajji_ticket_private.hash(secret) AND link_hash=source;
 RETURN result||jsonb_build_object('secret',fresh);
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_admin_upgrade_resume(text,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.autojualan_contest_admin_upgrade_resume(k text,secret text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$ SELECT hajji_ticket_private.contest_admin_upgrade_resume(k,secret) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_admin_upgrade_resume(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_admin_upgrade_resume(text,text),hajji_ticket_private.contest_admin_upgrade_resume(text,text) TO anon;
NOTIFY pgrst,'reload schema';
