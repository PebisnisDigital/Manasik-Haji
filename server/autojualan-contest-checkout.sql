-- A free affiliate can open a pending invoice on their own registration.
-- Preserve acquisition history, the affiliate ID and all link revocations.
CREATE TABLE hajji_ticket_private.contest_purchases (
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 signup_method text NOT NULL, email_verified_at timestamptz, enrolled_at timestamptz NOT NULL,
 checkout_at timestamptz NOT NULL DEFAULT now(), source_link text, source_expires timestamptz,
 checkout_tx xid8 NOT NULL DEFAULT pg_current_xact_id()
);
ALTER TABLE hajji_ticket_private.contest_purchases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.contest_purchases FROM PUBLIC,anon,authenticated;

-- Keep the original identity guard. The only new transition is an invoice
-- opened by the verified checkout function in this same transaction.
DO $patch$
DECLARE
 src text:=pg_get_functiondef('hajji_ticket_private.guard_affiliate_only_identity()'::regprocedure);
 marker text:=$m$ IF (OLD.program='affiliate_only' OR NEW.program='affiliate_only') AND$m$;
 addition text:=$a$ IF OLD.program='affiliate_only' AND OLD.status='affiliate_only' AND OLD.access_suspended IS FALSE
   AND NEW.id=OLD.id AND NEW.status='pending' AND NEW.program='hajj' AND NEW.access_suspended IS FALSE
   AND NEW.email=OLD.email AND NEW.phone=OLD.phone AND NEW.name=OLD.name AND NEW.secret_hash<>OLD.secret_hash
   AND NEW.approved IS NULL AND NEW.approved_by IS NULL AND NEW.claimed IS NULL
   AND NEW.amount>=1000 AND NEW.checkout_expires_at>now() AND NEW.referrer_id IS DISTINCT FROM OLD.id
   AND EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p
     WHERE p.registration_id=OLD.id AND p.checkout_tx=pg_current_xact_id())
 THEN RETURN NEW; END IF;
$a$;
BEGIN
 IF array_length(string_to_array(src,marker),1) IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Unexpected identity guard'; END IF;
 EXECUTE replace(src,marker,addition||marker);
END $patch$;

-- The new invoice cookie can still use the free dashboard while payment
-- is pending, only for the lifetime of the original, unrevoked contest link.
-- The old scoped cookie is never accepted as a payment credential.
DO $patch$
DECLARE
 src text:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
 marker text:=$m$ IF magic_required AND NOT contest_session AND hajji_ticket_private.contest_free_access(r.id) THEN$m$;
 extra text:=$m$ AND NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required mr WHERE mr.registration_id=r.id AND NOT contest_session)$m$;
 addition text:=$a$ IF magic_required AND NOT contest_session AND r.status IN ('pending','reported')
    AND r.secret_hash=hajji_ticket_private.hash(secret)
    AND EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p
      JOIN hajji_ticket_private.contest_admin_magic_links l ON l.registration_id=p.registration_id AND l.token_hash=p.source_link
      JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=p.registration_id
      WHERE p.registration_id=r.id AND NOT l.revoked AND p.source_expires>now() AND m.active AND m.approved_at IS NOT NULL)
 THEN invoice_contest:=true; END IF;
$a$;
BEGIN
 IF array_length(string_to_array(src,marker),1) IS DISTINCT FROM 2 OR
    array_length(string_to_array(src,extra),1) IS DISTINCT FROM 2 OR
    array_length(string_to_array(src,'magic_required boolean:=false;'),1) IS DISTINCT FROM 2 OR
    array_length(string_to_array(src,'(NOT magic_required OR contest_session)'),1) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'Unexpected contest gateway'; END IF;
 src:=replace(src,'magic_required boolean:=false;','magic_required boolean:=false; invoice_contest boolean:=false;');
 src:=replace(src,marker,addition||replace(marker,'IF magic_required','IF NOT invoice_contest AND magic_required'));
 src:=replace(src,'(NOT magic_required OR contest_session)','(NOT magic_required OR contest_session OR invoice_contest)');
 src:=replace(src,extra,replace(extra,'AND NOT contest_session','AND NOT contest_session AND NOT invoice_contest'));
 EXECUTE src;
END $patch$;

CREATE FUNCTION hajji_ticket_private.contest_checkout(k text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 r hajji_ticket_private.registrations; info jsonb; offer jsonb; ticket jsonb; destination jsonb;
 source_hash text; expires timestamptz; token text; method text:=data->>'method';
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
 IF data->'expected_amount' IS DISTINCT FROM offer->'amount' OR offer->>'referrer_id'=r.id
    OR EXISTS(SELECT 1 FROM hajji_ticket_private.registrations owner WHERE owner.id=offer->>'referrer_id'
       AND (lower(trim(owner.email))=lower(trim(r.email)) OR hajji_ticket_private.normalize_phone(owner.phone)=hajji_ticket_private.normalize_phone(r.phone)))
 THEN RETURN '{"failure":"price"}'; END IF;
 INSERT INTO hajji_ticket_private.contest_purchases(registration_id,signup_method,email_verified_at,enrolled_at,source_link,source_expires)
 VALUES(r.id,r.affiliate_signup_method,r.affiliate_email_verified_at,r.created,source_hash,expires);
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
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_checkout(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.autojualan_contest_checkout(k text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.contest_checkout(k,secret,ip,data) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_checkout(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_checkout(text,text,text,jsonb),hajji_ticket_private.contest_checkout(text,text,text,jsonb) TO anon;
NOTIFY pgrst,'reload schema';
