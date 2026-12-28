-- Prospective contest upgrades only; no historical balances are altered.
ALTER TABLE hajji_ticket_private.contest_purchases
 ADD COLUMN upgrade_commission_policy boolean NOT NULL DEFAULT false,
 ADD COLUMN locked_inviter_id text,
 ADD COLUMN self_commission integer NOT NULL DEFAULT 0,
 ADD COLUMN self_base_amount integer,
 ADD CONSTRAINT contest_purchase_self_commission_check CHECK (
  (NOT upgrade_commission_policy AND self_commission=0 AND self_base_amount IS NULL AND locked_inviter_id IS NULL)
  OR (upgrade_commission_policy AND self_base_amount IS NOT NULL AND self_base_amount BETWEEN 1000 AND 999999
      AND self_commission IN (0,self_base_amount*30/100)
      AND locked_inviter_id IS DISTINCT FROM registration_id)
 );

-- The caller must already have authorized and locked the registration. This
-- private helper never authenticates a user or accepts untrusted money values.
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_upgrade_awards(rid text, offer jsonb, inviter text)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $fn$
DECLARE owner_id text:=offer->>'referrer_id'; payee text; paid_amount integer:=(offer->>'amount')::integer;
 self_award integer:=0; referral_award integer:=0; rate integer; cfg hajji_ticket_private.referral_settings;
BEGIN
 IF paid_amount IS NULL OR paid_amount NOT BETWEEN 1000 AND 999999 OR inviter=rid THEN RAISE EXCEPTION 'Penawaran tidak valid.'; END IF;
 SELECT * INTO cfg FROM hajji_ticket_private.referral_settings WHERE id;
 IF owner_id=rid THEN
  IF NOT cfg.enabled OR NOT hajji_ticket_private.affiliate_referral_eligible(rid) OR NOT EXISTS(
     SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=rid AND m.active AND m.approved_at IS NOT NULL)
  THEN RAISE EXCEPTION 'Affiliate belum aktif.'; END IF;
  self_award:=paid_amount*30/100;
 ELSIF owner_id IS NOT NULL AND EXISTS(
   SELECT 1 FROM hajji_ticket_private.registrations a JOIN hajji_ticket_private.registrations b ON b.id=rid
   WHERE a.id=owner_id AND (lower(trim(a.email))=lower(trim(b.email)) OR hajji_ticket_private.normalize_phone(a.phone)=hajji_ticket_private.normalize_phone(b.phone)))
 THEN RAISE EXCEPTION 'Kode affiliate tidak valid.'; END IF;
 -- A first contest inviter cannot be displaced by a different coupon.
 -- Organic participants may still credit an ordinary third-party coupon.
 payee:=coalesce(inviter,CASE WHEN owner_id IS DISTINCT FROM rid THEN owner_id END);
 IF payee IS NOT NULL THEN
  IF NOT cfg.enabled OR NOT hajji_ticket_private.affiliate_referral_eligible(payee) OR NOT EXISTS(
    SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=payee AND m.active AND m.approved_at IS NOT NULL)
  THEN
   -- Keep historical attribution, but do not pay a disabled affiliate.
   payee:=NULL;
  ELSE
   IF EXISTS(SELECT 1 FROM hajji_ticket_private.registrations a JOIN hajji_ticket_private.registrations b ON b.id=rid
     WHERE a.id=payee AND (lower(trim(a.email))=lower(trim(b.email)) OR hajji_ticket_private.normalize_phone(a.phone)=hajji_ticket_private.normalize_phone(b.phone)))
   THEN RAISE EXCEPTION 'Kode affiliate tidak valid.'; END IF;
   rate:=CASE WHEN hajji_ticket_private.contest_free_access(payee) THEN cfg.free_commission_percent ELSE cfg.commission_percent END;
   IF rate IS NULL OR rate NOT BETWEEN 0 AND 50 THEN RAISE EXCEPTION 'Komisi affiliate belum diatur.'; END IF;
   referral_award:=paid_amount*rate/100;
  END IF;
 END IF;
 RETURN offer||jsonb_build_object('referrer_id',payee,'commission',referral_award,'self_commission',self_award);
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_upgrade_awards(text,jsonb,text) FROM PUBLIC,anon,authenticated;

-- Only approved, paid invoices with the matching snapshot can earn. A single
-- purchase row (primary key registration_id) prevents duplicate self credits.
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_self_earned(rid text)
RETURNS bigint LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT COALESCE(sum(p.self_commission),0)
 FROM hajji_ticket_private.contest_purchases p
 JOIN hajji_ticket_private.registrations r ON r.id=p.registration_id
 WHERE (rid IS NULL OR r.id=rid) AND p.upgrade_commission_policy
   AND r.program IN ('hajj','umrah') AND r.status='approved' AND r.amount>=1000
   AND p.self_base_amount=r.amount
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_self_earned(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_wallet(rid text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with earnings as (select coalesce(sum(referral_commission),0) as earned from hajji_ticket_private.registrations where referrer_id=rid and status='approved' and program in ('hajj','umrah') and amount>=1000),
 withdrawals as (select coalesce(sum(amount) filter(where status='paid'),0) paid,coalesce(sum(amount) filter(where status in ('pending','processing')),0) reserved from hajji_ticket_private.affiliate_withdrawals where registration_id=rid)
 select jsonb_build_object('earned',earned+s.own,'referral_earned',earned,'self_purchase_earned',s.own,'paid',paid,'reserved',reserved,'available',greatest(0,earned+s.own-paid-reserved),'shortfall',greatest(0,paid+reserved-earned-s.own)) from earnings cross join withdrawals cross join lateral (select hajji_ticket_private.contest_self_earned(rid) own) s
$function$
;

CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_checkout(k text, secret text, ip text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 r hajji_ticket_private.registrations; info jsonb; offer jsonb; ticket jsonb; destination jsonb;
 source_hash text; expires timestamptz; token text; first_inviter text; method text:=data->>'method';
 denied jsonb:='{"failure":"session"}';
BEGIN
 IF k IS NULL OR length(k)<>64 OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.settings WHERE id AND gateway_hash=hajji_ticket_private.hash(k))
 THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501'; END IF;
 IF coalesce(secret,'') !~ '^[a-f0-9]{64}$' OR coalesce(data->>'contest_id','') !~ '^HJ-[A-F0-9]{12}$'
    OR data->'consent' IS DISTINCT FROM 'true'::jsonb OR data->>'program' IS DISTINCT FROM 'hajj'
 THEN RETURN denied; END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('contest-purchase:'||coalesce(ip,'unknown')),20,interval '30 minutes')
 THEN RETURN '{"failure":"limited"}'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(940621);
 SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=data->>'contest_id' FOR UPDATE;
 IF r.id IS NULL OR r.program<>'affiliate_only' OR r.status<>'affiliate_only' OR r.access_suspended IS DISTINCT FROM false
   OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments e WHERE e.registration_id=r.id)
   OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id AND m.active AND m.approved_at IS NOT NULL)
 THEN RETURN denied; END IF;
 info:=hajji_ticket_private.gateway(k,'get',secret,ip,'{}');
 IF info#>>'{registration,id}' IS DISTINCT FROM r.id OR info->>'memberAreaAccess' IS DISTINCT FROM 'affiliate_only'
 THEN RETURN denied; END IF;
 SELECT l.token_hash,s.expires_at INTO source_hash,expires
 FROM hajji_ticket_private.contest_admin_magic_sessions s JOIN hajji_ticket_private.contest_admin_magic_links l ON s.link_hash=l.token_hash
 WHERE l.registration_id=r.id AND NOT l.revoked AND s.expires_at>now() AND s.secret_hash=hajji_ticket_private.hash(secret) FOR SHARE OF s,l;
 IF source_hash IS NULL AND (r.secret_hash IS DISTINCT FROM hajji_ticket_private.hash(secret)
    OR EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required mr WHERE mr.registration_id=r.id))
 THEN RETURN denied; END IF;
 IF lower(regexp_replace(trim(data->>'name'),'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(trim(r.name),'[[:space:]]+',' ','g'))
    OR lower(trim(data->>'email')) IS DISTINCT FROM lower(trim(r.email))
    OR coalesce(data->>'phone','') !~ '^([+]?62|0)8[0-9]{7,12}$'
    OR hajji_ticket_private.normalize_phone(data->>'phone') IS DISTINCT FROM hajji_ticket_private.normalize_phone(r.phone)
 THEN RETURN '{"failure":"identity"}'; END IF;

 ticket:=hajji_ticket_private.gateway(k,'get','',ip,'{}')->'ticket';
 IF method='transfer' AND (ticket->>'manual_enabled')::boolean THEN
  SELECT value INTO destination FROM jsonb_array_elements(ticket->'bank_options') WHERE value->>'id'=data->>'bank_id';
  IF destination IS NULL THEN RETURN '{"failure":"payment"}'; END IF;
 ELSIF method='qris' AND (ticket->>'qris_enabled')::boolean AND (ticket->>'qris_test')::boolean IS FALSE THEN
  destination:=NULL;
 ELSE RETURN '{"failure":"payment"}'; END IF;
 IF coalesce(data->>'coupon','') !~ '^[A-Z0-9_-]{2,30}$' THEN RETURN '{"failure":"price"}'; END IF;
 BEGIN
  offer:=hajji_ticket_private.quote_coupon(data->>'coupon');
 EXCEPTION WHEN raise_exception THEN RETURN '{"failure":"price"}';
 END;
 IF data->'expected_amount' IS DISTINCT FROM offer->'amount' THEN RETURN '{"failure":"price"}'; END IF;
 SELECT a.inviter_id INTO first_inviter FROM hajji_ticket_private.contest_invitation_attributions a WHERE a.registration_id=r.id;
 BEGIN
  offer:=hajji_ticket_private.contest_upgrade_awards(r.id,offer,first_inviter);
 EXCEPTION WHEN raise_exception THEN RETURN '{"failure":"price"}'; END;
 INSERT INTO hajji_ticket_private.contest_purchases(registration_id,signup_method,email_verified_at,enrolled_at,source_link,source_expires,
    upgrade_commission_policy,locked_inviter_id,self_commission,self_base_amount)
 VALUES(r.id,r.affiliate_signup_method,r.affiliate_email_verified_at,r.created,source_hash,expires,
    true,first_inviter,(offer->>'self_commission')::int,(offer->>'amount')::int);
 token:=hajji_ticket_private.random_token();
 UPDATE hajji_ticket_private.registrations SET
  program='hajj',status='pending',secret_hash=hajji_ticket_private.hash(token),
  affiliate_signup_method=NULL,affiliate_email_verified_at=NULL,created=statement_timestamp(),
  checkout_expires_at=statement_timestamp()+make_interval(mins=>(ticket->>'checkout_minutes')::int),
  payment_method=method,transfer_destination=destination,amount=(offer->>'amount')::int,
  discount=(offer->>'discount')::int,coupon_code=offer->>'code',referrer_id=offer->>'referrer_id',
  referral_commission=(offer->>'commission')::int WHERE id=r.id;
 info:=hajji_ticket_private.gateway(k,'get',token,ip,'{}');
 IF info#>>'{registration,id}' IS DISTINCT FROM r.id OR info#>>'{registration,status}' IS DISTINCT FROM 'pending'
    OR info->>'memberAreaAccess' IS DISTINCT FROM 'affiliate_only' OR info->'ticket' IS NULL
 THEN RAISE EXCEPTION 'Invoice not available'; END IF;
 RETURN info||jsonb_build_object('secret',token);
END $function$
;

DO $patch$ DECLARE src text:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure); BEGIN
 IF (length(src)-length(replace(src,$old$  if coalesce(coupon->>'code','')<>'' and exists(select 1 from hajji_ticket_private.registrations where id=coupon->>'referrer_id' and (lower(email)=mail or regexp_replace(regexp_replace(phone,'^\+',''),'^0','62')=phone_norm)) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;$old$,'')))/length($old$  if coalesce(coupon->>'code','')<>'' and exists(select 1 from hajji_ticket_private.registrations where id=coupon->>'referrer_id' and (lower(email)=mail or regexp_replace(regexp_replace(phone,'^\+',''),'^0','62')=phone_norm)) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;$old$)<>1 THEN RAISE EXCEPTION 'Unexpected hajji_ticket_private.gateway(text,text,text,text,jsonb) source 0'; END IF;
 src:=replace(src,$old$  if coalesce(coupon->>'code','')<>'' and exists(select 1 from hajji_ticket_private.registrations where id=coupon->>'referrer_id' and (lower(email)=mail or regexp_replace(regexp_replace(phone,'^\+',''),'^0','62')=phone_norm)) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;$old$,$new$  IF r.id IS NOT NULL AND EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=r.id AND p.upgrade_commission_policy) THEN
   IF NOT invoice_contest AND magic_required THEN RAISE EXCEPTION 'Gunakan akses pendaftaran yang masih aktif.'; END IF;
   coupon:=hajji_ticket_private.contest_upgrade_awards(r.id,coupon,(SELECT p.locked_inviter_id FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=r.id));
   UPDATE hajji_ticket_private.contest_purchases SET self_commission=(coupon->>'self_commission')::integer,self_base_amount=(coupon->>'amount')::integer WHERE registration_id=r.id AND upgrade_commission_policy;
  ELSE
  if coalesce(coupon->>'code','')<>'' and exists(select 1 from hajji_ticket_private.registrations where id=coupon->>'referrer_id' and (lower(email)=mail or regexp_replace(regexp_replace(phone,'^\+',''),'^0','62')=phone_norm)) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;
  END IF;$new$);
 IF (length(src)-length(replace(src,$old$ if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;$old$,'')))/length($old$ if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;$old$)<>1 THEN RAISE EXCEPTION 'Unexpected hajji_ticket_private.gateway(text,text,text,text,jsonb) source 1'; END IF;
 src:=replace(src,$old$ if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;$old$,$new$ IF r.id IS NOT NULL AND r.status IN ('pending','reported') AND (invoice_contest OR NOT magic_required) AND EXISTS(
 SELECT 1 FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=r.id AND p.upgrade_commission_policy)
 THEN result=result||jsonb_build_object('contestUpgradeCommission',true); END IF;
 if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;$new$);
 IF (length(src)-length(replace(src,$old$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')$old$,'')))/length($old$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')$old$)<>1 THEN RAISE EXCEPTION 'Unexpected hajji_ticket_private.gateway(text,text,text,text,jsonb) source 2'; END IF;
 src:=replace(src,$old$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')$old$,$new$'earned',(hajji_ticket_private.affiliate_wallet(r.id)->>'earned')::bigint$new$);
 EXECUTE src; END $patch$;

DO $patch$ DECLARE src text:=pg_get_functiondef('hajji_ticket_private.referral_admin(text,jsonb)'::regprocedure); BEGIN
 IF (length(src)-length(replace(src,$old$'earned',(select coalesce(sum(x.referral_commission),0) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000)$old$,'')))/length($old$'earned',(select coalesce(sum(x.referral_commission),0) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000)$old$)<>1 THEN RAISE EXCEPTION 'Unexpected hajji_ticket_private.referral_admin(text,jsonb) source 0'; END IF;
 src:=replace(src,$old$'earned',(select coalesce(sum(x.referral_commission),0) from hajji_ticket_private.registrations x where x.referrer_id=r.id and x.status='approved' and x.program in ('hajj','umrah') and x.amount>=1000)$old$,$new$'earned',(hajji_ticket_private.affiliate_wallet(r.id)->>'earned')::bigint$new$);
 IF (length(src)-length(replace(src,$old$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000)$old$,'')))/length($old$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000)$old$)<>1 THEN RAISE EXCEPTION 'Unexpected hajji_ticket_private.referral_admin(text,jsonb) source 1'; END IF;
 src:=replace(src,$old$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000)$old$,$new$'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id is not null and status='approved' and program in ('hajj','umrah') and amount>=1000)+hajji_ticket_private.contest_self_earned(NULL),'self_purchase_earned',hajji_ticket_private.contest_self_earned(NULL)$new$);
 EXECUTE src; END $patch$;

NOTIFY pgrst,'reload schema';
