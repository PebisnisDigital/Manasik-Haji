-- Guest upgrades are invoice-only. Never rotate an existing member credential
-- or issue an affiliate/member session based on contact details.
CREATE TABLE hajji_ticket_private.contest_guest_invoices (
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 invoice_until timestamptz NOT NULL,
 checkout_tx xid8 NOT NULL DEFAULT pg_current_xact_id()
);
CREATE TABLE hajji_ticket_private.contest_guest_invoice_tokens (
 token_hash text PRIMARY KEY,
 registration_id text NOT NULL REFERENCES hajji_ticket_private.contest_guest_invoices(registration_id) ON DELETE CASCADE,
 invoice_until timestamptz NOT NULL,
 expires_at timestamptz NOT NULL
);
ALTER TABLE hajji_ticket_private.contest_guest_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE hajji_ticket_private.contest_guest_invoice_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.contest_guest_invoices,hajji_ticket_private.contest_guest_invoice_tokens FROM PUBLIC,anon,authenticated;

CREATE FUNCTION hajji_ticket_private.guest_invoice_registration(secret text)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT r.id FROM hajji_ticket_private.contest_guest_invoice_tokens t
 JOIN hajji_ticket_private.contest_guest_invoices i ON i.registration_id=t.registration_id AND i.invoice_until=t.invoice_until
 JOIN hajji_ticket_private.registrations r ON r.id=i.registration_id AND r.checkout_expires_at=i.invoice_until
 WHERE secret~'^[a-f0-9]{64}$' AND t.token_hash=hajji_ticket_private.hash(secret) AND t.expires_at>now()
 AND r.program='hajj' AND r.status IN ('pending','reported','approved') AND NOT r.access_suspended
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.guest_invoice_registration(text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION hajji_ticket_private.contest_guest_checkout(k text,op text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 r hajji_ticket_private.registrations; ticket jsonb; destination jsonb; offer jsonb;
 rid text; matches int; token text; first_inviter text; prior hajji_ticket_private.contest_purchases;
 method text:=data->>'method'; code text:=data->>'coupon'; oldref text:=data->>'recover_ref';
 deadline timestamptz; renewed boolean:=false; marker boolean; guest_name text:='Peserta AUTOJUALAN';
 denied jsonb:='{"failure":"review"}';
BEGIN
 IF k IS NULL OR length(k)<>64 OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.settings WHERE id AND gateway_hash=hajji_ticket_private.hash(k))
 THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING errcode='42501'; END IF;
 IF op NOT IN ('create','get','report') THEN RETURN denied; END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('guest-upgrade:'||op||':'||coalesce(ip,'unknown')),CASE WHEN op='get' THEN 240 ELSE 12 END,interval '30 minutes') THEN RETURN '{"failure":"limited"}'; END IF;
 ticket:=hajji_ticket_private.gateway(k,'get','',ip,'{}')->'ticket';
 IF op='create' THEN
  IF data->'consent' IS DISTINCT FROM 'true'::jsonb OR data->>'program' IS DISTINCT FROM 'hajj'
     OR length(trim(coalesce(data->>'name',''))) NOT BETWEEN 2 AND 60
     OR length(coalesce(data->>'email',''))>150 OR coalesce(data->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR coalesce(data->>'phone','') !~ '^([+]?62|0)8[0-9]{7,12}$' THEN RETURN denied; END IF;
  -- Serialize with the authenticated upgrade path. Exact contact pair only;
  -- a typo in the displayed name never changes the original record.
  PERFORM pg_catalog.pg_advisory_xact_lock(940621);
  SELECT count(*),min(x.id) INTO matches,rid FROM hajji_ticket_private.registrations x
   WHERE lower(trim(x.email))=lower(trim(data->>'email')) AND hajji_ticket_private.normalize_phone(x.phone)=hajji_ticket_private.normalize_phone(data->>'phone');
  IF matches<>1 THEN RETURN denied; END IF;
  -- Reject the ambiguous case where either contact belongs to another person.
  IF EXISTS(SELECT 1 FROM hajji_ticket_private.registrations x WHERE x.id<>rid AND
      (lower(trim(x.email))=lower(trim(data->>'email')) OR hajji_ticket_private.normalize_phone(x.phone)=hajji_ticket_private.normalize_phone(data->>'phone'))) THEN RETURN denied; END IF;
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=rid FOR UPDATE;
  IF r.access_suspended OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments e WHERE e.registration_id=rid)
     OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=rid AND m.active AND m.approved_at IS NOT NULL)
     OR r.status='approved' THEN RETURN denied; END IF;
  SELECT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=rid AND p.upgrade_commission_policy) INTO marker;
  -- Existing active invoice: return its original terms, not a new purchase.
  IF marker AND r.program='hajj' AND r.status IN ('pending','reported') AND NOT hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) THEN
   deadline:=r.checkout_expires_at;
   INSERT INTO hajji_ticket_private.contest_guest_invoices(registration_id,invoice_until) VALUES(rid,deadline)
    ON CONFLICT(registration_id) DO NOTHING;
  ELSE
   IF r.program='affiliate_only' AND r.status='affiliate_only' THEN
    IF EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=rid) THEN RETURN denied; END IF;
   ELSIF marker AND r.program='hajj' AND r.status='pending' AND hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) THEN
    IF r.approved IS NOT NULL OR r.bank_reference IS NOT NULL OR EXISTS(SELECT 1 FROM hajji_ticket_private.qris_orders q WHERE q.registration_id=rid AND NOT q.is_test AND q.status IN ('pending','creating','success')) THEN RETURN '{"failure":"pending"}'; END IF;
    SELECT * INTO prior FROM hajji_ticket_private.contest_purchases p WHERE p.registration_id=rid AND p.upgrade_commission_policy FOR UPDATE;
    IF prior.registration_id IS NULL THEN RETURN denied; END IF;
    renewed:=true;
   ELSE RETURN denied; END IF;
   IF method='transfer' AND (ticket->>'manual_enabled')::boolean THEN
    SELECT value INTO destination FROM jsonb_array_elements(ticket->'bank_options') WHERE value->>'id'=data->>'bank_id';
    IF destination IS NULL THEN RETURN '{"failure":"payment"}'; END IF;
   ELSIF method='qris' AND (ticket->>'qris_enabled')::boolean AND NOT (ticket->>'qris_test')::boolean THEN destination:=NULL;
   ELSE RETURN '{"failure":"payment"}'; END IF;
   IF code !~ '^[A-Z0-9_-]{2,30}$' OR code IS NULL THEN RETURN '{"failure":"price"}'; END IF;
   IF oldref IS NOT NULL THEN
    -- A stale URL may fall back to the exact matched member's own active
    -- coupon. Never replace a valid referral or manually selected code.
    IF oldref !~ '^[A-Z0-9][A-Z0-9-]{2,29}$' OR code<>'MAUCUAN' OR hajji_ticket_private.affiliate_owner(oldref) IS NOT NULL THEN RETURN '{"failure":"price"}'; END IF;
    SELECT coalesce(m.coupon_code,m.code,m.registration_id) INTO code FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=rid;
   END IF;
   BEGIN
    offer:=hajji_ticket_private.quote_coupon(code);
    IF oldref IS NOT NULL AND offer->>'referrer_id' IS DISTINCT FROM rid THEN RETURN '{"failure":"price"}'; END IF;
    IF data->'expected_amount' IS DISTINCT FROM offer->'amount' THEN RETURN '{"failure":"price"}'; END IF;
    IF renewed THEN first_inviter:=prior.locked_inviter_id;
    ELSE SELECT a.inviter_id INTO first_inviter FROM hajji_ticket_private.contest_invitation_attributions a WHERE a.registration_id=rid; END IF;
    offer:=hajji_ticket_private.contest_upgrade_awards(rid,offer,first_inviter);
   EXCEPTION WHEN raise_exception THEN RETURN '{"failure":"price"}'; END;
   IF renewed THEN
    INSERT INTO hajji_ticket_private.expired_checkouts VALUES(r.id,r.created,r.checkout_expires_at,r.amount,r.discount,r.coupon_code,r.referrer_id,r.payment_method);
    UPDATE hajji_ticket_private.contest_purchases SET self_commission=(offer->>'self_commission')::int,self_base_amount=(offer->>'amount')::int WHERE registration_id=rid;
    UPDATE hajji_ticket_private.resume_tokens SET used=true WHERE registration_id=rid AND NOT used;
   ELSE
    INSERT INTO hajji_ticket_private.contest_purchases(registration_id,signup_method,email_verified_at,enrolled_at,upgrade_commission_policy,locked_inviter_id,self_commission,self_base_amount)
    VALUES(rid,r.affiliate_signup_method,r.affiliate_email_verified_at,r.created,true,first_inviter,(offer->>'self_commission')::int,(offer->>'amount')::int);
   END IF;
   deadline:=statement_timestamp()+make_interval(mins=>(ticket->>'checkout_minutes')::int);
   INSERT INTO hajji_ticket_private.contest_guest_invoices(registration_id,invoice_until) VALUES(rid,deadline)
    ON CONFLICT(registration_id) DO UPDATE SET invoice_until=excluded.invoice_until,checkout_tx=pg_current_xact_id();
   UPDATE hajji_ticket_private.registrations SET program='hajj',status='pending',
    secret_hash=CASE WHEN NOT renewed AND EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required m WHERE m.registration_id=rid)
     THEN hajji_ticket_private.hash(hajji_ticket_private.random_token()) ELSE secret_hash END,
    affiliate_signup_method=NULL,affiliate_email_verified_at=NULL,created=statement_timestamp(),
    checkout_expires_at=deadline,payment_method=method,transfer_destination=destination,amount=(offer->>'amount')::int,
    discount=(offer->>'discount')::int,coupon_code=offer->>'code',referrer_id=offer->>'referrer_id',
    referral_commission=(offer->>'commission')::int,reference=NULL,claimed=NULL WHERE id=rid RETURNING * INTO r;

  END IF;
  -- Existing member credentials and all contact fields remain unchanged.
  token:=hajji_ticket_private.random_token();
  INSERT INTO hajji_ticket_private.contest_guest_invoice_tokens VALUES(hajji_ticket_private.hash(token),rid,deadline,now()+interval '7 days');
  guest_name:=trim(data->>'name');
 ELSE
  rid:=hajji_ticket_private.guest_invoice_registration(secret);
  IF rid IS NULL THEN RETURN denied; END IF;
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=rid FOR UPDATE;
  IF hajji_ticket_private.guest_invoice_registration(secret) IS DISTINCT FROM r.id THEN RETURN denied; END IF;
  IF op='report' THEN
   IF r.payment_method<>'transfer' OR r.status NOT IN ('pending','reported') OR hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at)
      OR data->>'invoice_id' IS DISTINCT FROM r.id OR (data->>'invoice_until')::timestamptz IS DISTINCT FROM r.checkout_expires_at THEN RETURN '{"failure":"pending"}'; END IF;
   UPDATE hajji_ticket_private.registrations SET status='reported',reference='Transfer dilaporkan peserta. Cek bukti WhatsApp dan mutasi.',claimed=now()
    WHERE id=rid AND status='pending' RETURNING * INTO r;
   IF NOT FOUND THEN SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=rid; END IF;
  END IF;
 END IF;
 -- Invoice data only; never expose stored contacts, bank profile, network,
 -- affiliate balance, or existing account session/secret to guest browser.
 ticket:=ticket||jsonb_build_object('bank',r.transfer_destination->>'bank','account',r.transfer_destination->>'account','holder',r.transfer_destination->>'holder');
 RETURN jsonb_build_object('guestInvoice',true,'server_now',clock_timestamp(),'ticket',ticket,
  'registration',jsonb_build_object('id',r.id,'name',guest_name,'program',r.program,'status',r.status,
   'amount',r.amount,'discount',r.discount,'payment_method',r.payment_method,'coupon',r.coupon_code,
   'checkout_expires_at',r.checkout_expires_at,'checkout_expired',hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at),'access_suspended',false))
  ||CASE WHEN token IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('invoice_token',token) END;
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_guest_checkout(text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.autojualan_contest_guest_checkout(k text,op text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.contest_guest_checkout(k,op,secret,ip,data) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_guest_checkout(text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_guest_checkout(text,text,text,text,jsonb),hajji_ticket_private.contest_guest_checkout(text,text,text,text,jsonb) TO anon;

-- The existing upgrade trigger normally rotates the invoice bearer. This
-- new operation has no member bearer to issue, so permit retaining legacy
-- valid credentials only when its private marker was written in this transaction.
DO $patch$ DECLARE src text:=pg_get_functiondef('hajji_ticket_private.guard_affiliate_only_identity()'::regprocedure);
 a text:=$a$AND NEW.name=OLD.name AND NEW.secret_hash<>OLD.secret_hash$a$;
BEGIN
 IF array_length(string_to_array(src,a),1)<>2 THEN RAISE EXCEPTION 'Unexpected identity guard'; END IF;
 src:=replace(src,a,$a$AND NEW.name=OLD.name AND (NEW.secret_hash<>OLD.secret_hash OR EXISTS(
   SELECT 1 FROM hajji_ticket_private.contest_guest_invoices i WHERE i.registration_id=OLD.id AND i.checkout_tx=pg_current_xact_id() AND i.invoice_until=NEW.checkout_expires_at))$a$);
 EXECUTE src;
END $patch$;
-- QRIS receives the separate invoice-only credential, not a member bearer.
DO $patch$ DECLARE src text:=pg_get_functiondef('hajji_ticket_private.qris_gateway(text,text,text,jsonb)'::regprocedure);
 a text:=$a$elsif secret~'^[a-f0-9]{64}$' then select id into rid from hajji_ticket_private.registrations where secret_hash=hajji_ticket_private.hash(secret);end if;$a$;
 b text:=$b$or r.secret_hash is distinct from hajji_ticket_private.hash(secret) then raise exception 'Tagihan kedaluwarsa. Daftar ulang.';$b$;
BEGIN
 IF array_length(string_to_array(src,a),1)<>2 OR array_length(string_to_array(src,b),1)<>2 THEN RAISE EXCEPTION 'Unexpected QRIS gateway'; END IF;
 src:=replace(src,a,$a$elsif secret~'^[a-f0-9]{64}$' then select id into rid from hajji_ticket_private.registrations where secret_hash=hajji_ticket_private.hash(secret);if rid is null then rid:=hajji_ticket_private.guest_invoice_registration(secret);end if;end if;$a$);
 src:=replace(src,b,$b$or (r.secret_hash is distinct from hajji_ticket_private.hash(secret) and hajji_ticket_private.guest_invoice_registration(secret) is distinct from r.id) then raise exception 'Tagihan kedaluwarsa. Daftar ulang.';$b$);
 EXECUTE src;
END $patch$;
-- The existing lookup must not mint member access for a contact-only guest upgrade.
DO $patch$ DECLARE src text:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
 a text:=$a$elsif hajji_ticket_private.contest_free_access(r.id) then
      -- Contacts alone do not recover a contest account or mint a new bearer.$a$;
BEGIN
 IF array_length(string_to_array(src,a),1)<>2 THEN RAISE EXCEPTION 'Unexpected lookup gateway'; END IF;
 src:=replace(src,a,$a$elsif hajji_ticket_private.contest_free_access(r.id) OR EXISTS(SELECT 1 FROM hajji_ticket_private.contest_guest_invoices g WHERE g.registration_id=r.id) then
      -- Contacts alone do not recover a contest account or mint a new bearer.$a$);
 EXECUTE src;
END $patch$;
NOTIFY pgrst,'reload schema';
