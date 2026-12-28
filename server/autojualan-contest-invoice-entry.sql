-- A verified invoice browser can enroll once and retain the same cookie.
-- Do not bypass a previous admin issue, revocation, suspension or disabled account.
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_invoice_entry(k text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 r hajji_ticket_private.registrations;
 result jsonb;
BEGIN
 IF k IS NULL OR length(k)<>64 OR NOT EXISTS (
  SELECT 1 FROM hajji_ticket_private.settings WHERE id AND gateway_hash=hajji_ticket_private.hash(k)
 ) THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501'; END IF;
 IF coalesce(secret,'') !~ '^[a-f0-9]{64}$' THEN RETURN '{"status":"denied"}'::jsonb; END IF;
 SELECT * INTO r FROM hajji_ticket_private.registrations
 WHERE secret_hash=hajji_ticket_private.hash(secret) FOR UPDATE;
 IF r.id IS NULL OR r.access_suspended IS DISTINCT FROM false OR r.program NOT IN ('hajj','umrah')
    OR r.status NOT IN ('pending','reported')
    OR EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required WHERE registration_id=r.id)
    OR EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_links WHERE registration_id=r.id)
    OR EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members WHERE registration_id=r.id AND (active IS NOT TRUE OR approved_at IS NULL))
 THEN RETURN '{"status":"denied"}'::jsonb; END IF;
 -- The gateway checks exact email and phone under lock and records referral attribution.
 result:=hajji_ticket_private.gateway(k,'contest-enroll',secret,ip,data);
 IF result->>'status' IS DISTINCT FROM 'registered' THEN RETURN result; END IF;
 IF result->>'next' IS DISTINCT FROM '/affiliasi' OR NOT hajji_ticket_private.contest_free_access(r.id)
 THEN RAISE EXCEPTION 'Akses kontes belum tersedia.'; END IF;
 -- Only the insertion trigger inside this transaction could have added this flag.
 -- Restore the supported invoice-session mode. Subsequent admin actions take priority.
 DELETE FROM hajji_ticket_private.contest_admin_magic_required WHERE registration_id=r.id;
 RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_invoice_entry(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.autojualan_contest_invoice_entry(k text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.contest_invoice_entry(k,secret,ip,data) $fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_invoice_entry(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_invoice_entry(text,text,text,jsonb),hajji_ticket_private.contest_invoice_entry(text,text,text,jsonb) TO anon;
NOTIFY pgrst,'reload schema';
