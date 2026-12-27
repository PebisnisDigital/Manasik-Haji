-- Approval binds an active admin-issued contest link to a separate paid
-- credential on the SAME registration. Never promote a browser session.
-- Run after autojualan-contest-magic.sql. No change to invoices or contacts.
CREATE OR REPLACE FUNCTION hajji_ticket_private.bind_contest_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
BEGIN
 IF NEW.status='approved' AND OLD.status IS DISTINCT FROM NEW.status
    AND NEW.program IN ('hajj','umrah') AND NEW.access_suspended IS FALSE THEN
  INSERT INTO hajji_ticket_private.links(token_hash,registration_id)
  SELECT hajji_ticket_private.hash('contest-paid:'||c.token_hash),NEW.id
  FROM hajji_ticket_private.contest_admin_magic_links c
  JOIN hajji_ticket_private.contest_enrollments e ON e.registration_id=c.registration_id
  JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=c.registration_id
  WHERE c.registration_id=NEW.id AND NOT c.revoked AND m.active AND m.approved_at IS NOT NULL
  ON CONFLICT(token_hash) DO NOTHING;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.bind_contest_payment() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE TRIGGER bind_contest_payment AFTER UPDATE OF status ON hajji_ticket_private.registrations
 FOR EACH ROW EXECUTE FUNCTION hajji_ticket_private.bind_contest_payment();

-- Reset/revoke in the paid member menu already revokes the bound credential.
-- A contest-side revocation must invalidate sessions minted from it as well.
CREATE OR REPLACE FUNCTION hajji_ticket_private.revoke_contest_payment_link()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
BEGIN
 UPDATE hajji_ticket_private.links SET revoked=true
 WHERE registration_id=OLD.registration_id AND NOT revoked
 AND token_hash=hajji_ticket_private.hash('contest-paid:'||OLD.token_hash);
 RETURN OLD;
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.revoke_contest_payment_link() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE TRIGGER revoke_contest_payment_link AFTER UPDATE OF revoked OR DELETE ON hajji_ticket_private.contest_admin_magic_links
 FOR EACH ROW EXECUTE FUNCTION hajji_ticket_private.revoke_contest_payment_link();

-- Only the gateway can call this after checking the capability, rate limit
-- and fragment format. A missing binding is never created during sign-in.
CREATE OR REPLACE FUNCTION hajji_ticket_private.redeem_paid_contest(tok text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE
 r hajji_ticket_private.registrations;
 ch text:=hajji_ticket_private.hash(tok);
 ph text:=hajji_ticket_private.hash('contest-paid:'||ch);
 session_key text;
BEGIN
 SELECT rr.* INTO r FROM hajji_ticket_private.registrations rr
 JOIN hajji_ticket_private.contest_admin_magic_links c ON c.registration_id=rr.id
 WHERE c.token_hash=ch AND NOT c.revoked FOR UPDATE OF rr;
 IF r.id IS NULL OR r.status<>'approved' THEN RETURN NULL; END IF;
 IF r.access_suspended IS DISTINCT FROM false OR r.program NOT IN ('hajj','umrah')
    OR NOT EXISTS (
     SELECT 1 FROM hajji_ticket_private.links p
     JOIN hajji_ticket_private.contest_admin_magic_links c ON c.registration_id=p.registration_id
     JOIN hajji_ticket_private.contest_enrollments e ON e.registration_id=p.registration_id
     WHERE p.registration_id=r.id AND p.token_hash=ph AND NOT p.revoked
       AND c.token_hash=ch AND NOT c.revoked FOR SHARE OF p,c,e
    ) THEN RETURN jsonb_build_object('status','denied'); END IF;
 session_key:=hajji_ticket_private.random_token();
 INSERT INTO hajji_ticket_private.sessions(secret_hash,link_hash)
 VALUES(hajji_ticket_private.hash(session_key),ph);
 RETURN jsonb_build_object('ok',true,'secret',session_key,'next','/member-area','memberAreaAccess','paid',
   'registration',jsonb_build_object('status',r.status,'program',r.program,'access_suspended',r.access_suspended),
   'contestRegistration',jsonb_build_object('status','registered','product','contest_50juta'));
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.redeem_paid_contest(text) FROM PUBLIC,anon,authenticated;

-- Patch only the existing contest branch. Preserve all independent gateway
-- updates, including merchant, referral and commission changes.
DO $patch$
DECLARE
 body text:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
 marker text:=$m$  SELECT rr.* INTO r FROM hajji_ticket_private.registrations rr JOIN hajji_ticket_private.contest_admin_magic_links l ON l.registration_id=rr.id$m$;
 addition text:=$a$  result:=hajji_ticket_private.redeem_paid_contest(data->>'token');
  IF result IS NOT NULL THEN RETURN result; END IF;
$a$;
BEGIN
 IF strpos(body,addition)>0 THEN RETURN; END IF;
 IF array_length(string_to_array(body,marker),1) IS DISTINCT FROM 2
    OR strpos(body,$m$IF op='contest-redeem' THEN$m$)=0
    OR strpos(body,marker)<strpos(body,$m$IF op='contest-redeem' THEN$m$)
 THEN RAISE EXCEPTION 'Unexpected contest gateway version'; END IF;
 EXECUTE replace(body,marker,addition||marker);
END $patch$;
