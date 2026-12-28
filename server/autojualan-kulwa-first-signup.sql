-- One-time first enrollment for unissued kulwa placeholders only.
-- Freeze the cohort at migration time. Recheck all eligibility at submission.
BEGIN;
CREATE VIEW hajji_ticket_private.unissued_kulwa_candidates WITH (security_invoker=true) AS
SELECT r.id AS registration_id,
 hajji_ticket_private.hash(jsonb_build_array(r.secret_hash,r.name,r.email,r.phone,k.id,k.affiliate_id,k.source_code,i.referral_code)::text) AS fingerprint
FROM hajji_ticket_private.registrations r
JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=r.id
JOIN hajji_ticket_private.contest_enrollments e ON e.registration_id=r.id
JOIN hajji_ticket_private.contest_admin_magic_required mr ON mr.registration_id=r.id
JOIN hajji_ticket_private.kulwa_leads k ON lower(trim(k.email))=lower(trim(r.email))
 AND hajji_ticket_private.normalize_phone(k.phone)=hajji_ticket_private.normalize_phone(r.phone)
 AND lower(trim(k.name))=lower(trim(r.name))
LEFT JOIN hajji_ticket_private.contest_invitation_attributions i ON i.registration_id=r.id
WHERE r.created < '2026-12-25 00:00:00+07' AND k.created_at<=r.created
 AND k.converted_registration_id IS NULL
 AND ((k.affiliate_id IS NULL AND k.source_code='DIRECT' AND i.registration_id IS NULL)
   OR (k.affiliate_id=i.inviter_id AND k.source_code=i.referral_code AND i.inviter_id<>r.id))
 AND r.program='affiliate_only' AND r.status='affiliate_only' AND r.amount=0 AND NOT r.access_suspended
 AND r.affiliate_signup_method='unverified_browser' AND r.affiliate_email_verified_at IS NULL
 AND r.reference IS NULL AND r.bank_reference IS NULL AND r.claimed IS NULL AND r.approved IS NULL
 AND r.payment_method IS NULL AND r.referrer_id IS NULL AND r.coupon_code IS NULL AND r.transfer_destination IS NULL
 AND r.checkout_expires_at IS NULL AND r.referral_commission=0
 AND m.active AND m.approved_at IS NOT NULL AND m.parent_coupon_code='MAUCUAN'
 AND m.code IS NULL AND m.coupon_code IS NULL AND m.code_changed_at IS NULL AND m.coupon_changed_at IS NULL
 AND m.contest_identity_verified_at IS NULL AND m.contest_identity_verified_by IS NULL
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.registrations x WHERE x.id<>r.id
   AND (lower(trim(x.email))=lower(trim(r.email)) OR hajji_ticket_private.normalize_phone(x.phone)=hajji_ticket_private.normalize_phone(r.phone)))
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.kulwa_leads x WHERE x.id<>k.id
   AND (lower(trim(x.email))=lower(trim(r.email)) OR hajji_ticket_private.normalize_phone(x.phone)=hajji_ticket_private.normalize_phone(r.phone)))
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.links x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.audit x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.registrations x WHERE x.referrer_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.qris_orders x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_aliases x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.resume_tokens x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_withdrawals x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.member_journey_progress x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.autojualan_plan x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.kulwa_leads x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.kulwa_leads x WHERE x.converted_registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_visits x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_crm x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_crm_history x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_bank_profiles x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_activation x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_activation_support x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_payout_events x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.affiliate_recovery_requests x WHERE x.affiliate_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.admin_contact_history x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.threads_connections x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.autojualan_capacity_waitlist x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.contest_invitation_attributions x WHERE x.inviter_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.contest_magic_links x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.expired_checkouts x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.expired_checkouts x WHERE x.referrer_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.contest_admin_magic_links x WHERE x.registration_id=r.id)
 AND NOT EXISTS (SELECT FROM hajji_ticket_private.contest_purchases x WHERE x.registration_id=r.id);
REVOKE ALL ON hajji_ticket_private.unissued_kulwa_candidates FROM PUBLIC,anon,authenticated;

CREATE TABLE hajji_ticket_private.kulwa_first_signups (
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 fingerprint text NOT NULL,
 first_signup_at timestamptz
);
ALTER TABLE hajji_ticket_private.kulwa_first_signups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.kulwa_first_signups FROM PUBLIC,anon,authenticated;
INSERT INTO hajji_ticket_private.kulwa_first_signups(registration_id,fingerprint)
 SELECT registration_id,fingerprint FROM hajji_ticket_private.unissued_kulwa_candidates;

-- Called only after the regular gateway and registration rate limits. Never
-- take a new inviter from the landing page for these historical signups.
CREATE FUNCTION hajji_ticket_private.start_unissued_kulwa(data jsonb)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE rid text; nm text:=data->>'name'; pn text:=data->>'phone'; mail text:=data->>'email'; newkey text;
BEGIN
 IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR octet_length(data::text)>1024 THEN RETURN NULL; END IF;
 IF data - ARRAY['name','phone','email','referral_code'] <> '{}'::jsonb
    OR jsonb_typeof(data->'name') IS DISTINCT FROM 'string'
    OR jsonb_typeof(data->'phone') IS DISTINCT FROM 'string'
    OR jsonb_typeof(data->'email') IS DISTINCT FROM 'string'
    OR length(trim(nm)) NOT BETWEEN 2 AND 60 OR nm~'[[:cntrl:]]'
    OR pn !~ '^628[0-9]{7,12}$' OR length(mail)>150
    OR mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 THEN RETURN NULL; END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock(940621);
 SELECT r.id INTO rid FROM hajji_ticket_private.kulwa_first_signups s
 JOIN hajji_ticket_private.registrations r ON r.id=s.registration_id
 JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=r.id
 WHERE s.first_signup_at IS NULL AND lower(trim(r.email))=lower(mail)
 AND hajji_ticket_private.normalize_phone(r.phone)=pn
 AND lower(regexp_replace(trim(r.name),'[[:space:]]+',' ','g'))=lower(trim(nm))
 FOR UPDATE OF s,r,m;
 IF NOT FOUND THEN RETURN NULL; END IF;

 UPDATE hajji_ticket_private.kulwa_first_signups s SET first_signup_at=now()
 FROM hajji_ticket_private.unissued_kulwa_candidates v
 WHERE s.registration_id=rid AND s.first_signup_at IS NULL
   AND v.registration_id=rid AND v.fingerprint=s.fingerprint;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Rotate the unissued registration secret. Keep the original ID and both
 -- attribution records intact. Only the scoped session leaves the wrapper.
 newkey:=hajji_ticket_private.random_token();
 UPDATE hajji_ticket_private.registrations SET secret_hash=hajji_ticket_private.hash(newkey) WHERE id=rid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pendaftaran belum tersedia.'; END IF;
 RETURN newkey;
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.start_unissued_kulwa(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_register_auto(k text,ip text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE result jsonb; first_key text; r hajji_ticket_private.registrations; v_link_hash text; session_key text;
BEGIN
 -- Existing signup RPC authenticates the gateway, rate limits, serializes
 -- identity creation, rejects ALL collisions and records referral attribution.
 result:=hajji_ticket_private.affiliate_register(k,ip,data);
 IF result->>'status'='denied' THEN
  first_key:=hajji_ticket_private.start_unissued_kulwa(data);
  IF first_key IS NOT NULL THEN result:=jsonb_build_object('status','created','secret',first_key); END IF;
 END IF;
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
COMMIT;
