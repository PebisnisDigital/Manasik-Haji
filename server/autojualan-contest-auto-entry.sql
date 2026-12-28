-- Fresh, collision-checked public contest signup receives a scoped browser session.
-- No reusable link is exposed; duplicate/recovery paths and paid access remain unchanged.
BEGIN;
ALTER TABLE hajji_ticket_private.contest_admin_magic_links
 ADD COLUMN IF NOT EXISTS issuance_source text NOT NULL DEFAULT 'admin';
ALTER TABLE hajji_ticket_private.contest_admin_magic_links ALTER COLUMN issued_by DROP NOT NULL;
ALTER TABLE hajji_ticket_private.contest_admin_magic_links
 ADD CONSTRAINT contest_magic_issuer_source CHECK ((issuance_source='admin' AND issued_by IS NOT NULL) OR (issuance_source='signup_browser' AND issued_by IS NULL));
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_register_auto(k text,ip text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE result jsonb; r hajji_ticket_private.registrations; v_link_hash text; session_key text;
BEGIN
 -- Existing signup RPC authenticates the gateway, rate limits, serializes
 -- identity creation, rejects ALL collisions and records referral attribution.
 result:=hajji_ticket_private.affiliate_register(k,ip,data);
 IF result->>'status' IS DISTINCT FROM 'created' THEN RETURN jsonb_build_object('status',result->>'status'); END IF;
 IF coalesce(result->>'secret','') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Pendaftaran belum tersedia.'; END IF;
 SELECT rr.* INTO r FROM hajji_ticket_private.registrations rr WHERE rr.secret_hash=hajji_ticket_private.hash(result->>'secret') FOR UPDATE;
 IF r.id IS NULL OR r.program IS DISTINCT FROM 'affiliate_only' OR r.status IS DISTINCT FROM 'affiliate_only'
    OR r.amount IS DISTINCT FROM 0 OR r.access_suspended IS DISTINCT FROM false
    OR NOT hajji_ticket_private.contest_free_access(r.id)
    OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments c WHERE c.registration_id=r.id)
    OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required m WHERE m.registration_id=r.id)
    OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id AND m.active AND m.approved_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Pendaftaran belum tersedia.'; END IF;
 -- An unrecoverable random link anchor uses the SAME revocation and entitlement
 -- checks as admin-issued links. Its raw token is never returned or retained.
 v_link_hash:=hajji_ticket_private.hash(hajji_ticket_private.random_token());
 session_key:=hajji_ticket_private.random_token();
 INSERT INTO hajji_ticket_private.contest_admin_magic_links(token_hash,registration_id,issued_by,issuance_source)
 VALUES(v_link_hash,r.id,NULL,'signup_browser');
 INSERT INTO hajji_ticket_private.contest_admin_magic_sessions(secret_hash,link_hash)
 VALUES(hajji_ticket_private.hash(session_key),v_link_hash);
 RETURN jsonb_build_object('status','created','secret',session_key);
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_register_auto(text,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.autojualan_affiliate_register_auto(k text,ip text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.affiliate_register_auto(k,ip,data) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_affiliate_register_auto(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_affiliate_register_auto(text,text,jsonb),hajji_ticket_private.affiliate_register_auto(text,text,jsonb) TO anon;
NOTIFY pgrst,'reload schema';
COMMIT;
