-- Superadmin-only manual enrollment for Kontes 50 Juta. Existing paid invoices,
-- account data, referral attribution and commissions are never modified.
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_magic_admin(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE u uuid:=auth.uid(); r hajji_ticket_private.registrations; tok text; grp text;
  nm text; mail text; pn text; raw_phone text; contact_count integer;
  existing_identity boolean:=false; already_registered boolean:=false; created_profile boolean:=false;
  affiliate_active boolean; affiliate_kind text; magic_state text;
 BEGIN
  IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=u AND raw_app_meta_data->>'manasik_superadmin'='true') THEN
   RAISE EXCEPTION 'Akses superadmin diperlukan.' USING errcode='42501';
  END IF;
  IF op='manual-register' THEN
   IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR octet_length(data::text)>1024 OR data->'confirmed' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Konfirmasi pendaftaran Kontes oleh admin diperlukan.';
   END IF;
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(data) AS x(key) WHERE x.key NOT IN ('name','email','phone','confirmed')) OR
    jsonb_typeof(data->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(data->'email') IS DISTINCT FROM 'string' OR jsonb_typeof(data->'phone') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'Periksa nama, email, dan nomor WhatsApp peserta.';
   END IF;
   nm:=regexp_replace(trim(data->>'name'),'[[:space:]]+',' ','g');
   mail:=lower(trim(data->>'email'));
   raw_phone:=regexp_replace(trim(data->>'phone'),'[[:space:]()-]','','g');
   pn:=hajji_ticket_private.normalize_phone(raw_phone);
   IF length(nm) NOT BETWEEN 2 AND 60 OR (data->>'name')~'[[:cntrl:]]' OR length(mail)>150 OR
    mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' OR
    raw_phone !~ '^([+]?62|0)8[0-9]{7,12}$' OR pn !~ '^628[0-9]{7,12}$' THEN
    RAISE EXCEPTION 'Periksa nama, email, dan nomor WhatsApp peserta.';
   END IF;
   -- Serialize with public signup and paid checkout. Reuse only an unambiguous,
   -- exact normalized identity; never merge partial contacts or update an existing
   -- member's name, invoice, payment, affiliate codes, balances or attribution.
   PERFORM pg_catalog.pg_advisory_xact_lock(940621);
   SELECT count(*) INTO contact_count FROM hajji_ticket_private.registrations rr
    WHERE lower(trim(rr.email))=mail OR hajji_ticket_private.normalize_phone(rr.phone)=pn;
   IF contact_count>1 THEN RAISE EXCEPTION 'Kontak cocok dengan beberapa member. Periksa data member sebelum melanjutkan.'; END IF;
   IF contact_count=1 THEN
    SELECT * INTO r FROM hajji_ticket_private.registrations rr
     WHERE lower(trim(rr.email))=mail AND hajji_ticket_private.normalize_phone(rr.phone)=pn FOR UPDATE;
    IF r.id IS NULL THEN RAISE EXCEPTION 'Email atau WhatsApp sudah dipakai member lain. Gunakan data yang lengkap dan sama.'; END IF;
    SELECT count(*) INTO contact_count FROM hajji_ticket_private.registrations rr WHERE lower(trim(rr.email))=mail OR hajji_ticket_private.normalize_phone(rr.phone)=pn;
    IF contact_count<>1 THEN RAISE EXCEPTION 'Kontak berubah atau tidak unik. Muat ulang data member dahulu.'; END IF;
    IF lower(regexp_replace(trim(r.name),'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(nm) OR
       lower(trim(r.email)) IS DISTINCT FROM mail OR hajji_ticket_private.normalize_phone(r.phone) IS DISTINCT FROM pn THEN
     RAISE EXCEPTION 'Nama atau kontak berbeda dari data member. Periksa data asli sebelum menambah peserta.';
    END IF;
    IF r.access_suspended OR NOT ((r.program='affiliate_only' AND r.status='affiliate_only') OR (r.program IN ('hajj','umrah') AND r.status IN ('pending','reported','approved'))) THEN
     RAISE EXCEPTION 'Member tersebut tidak dapat ditambahkan. Periksa status akses terlebih dahulu.';
    END IF;
    existing_identity:=true;
    SELECT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments ce WHERE ce.registration_id=r.id) INTO already_registered;
   ELSE
    IF hajji_ticket_private.possible_member(nm,mail,pn) THEN
     RAISE EXCEPTION 'Mungkin data member sudah terdaftar. Periksa nama, email, dan WhatsApp untuk menghindari duplikat.';
    END IF;
    -- Register genuine free contest access only. The existing INSERT triggers
    -- create enrollment and affiliate profile; no browser secret is ever returned.
    tok:=hajji_ticket_private.random_token();
    BEGIN
     INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,status,amount,discount,referral_commission,affiliate_email_verified_at,affiliate_signup_method)
     VALUES('HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),hajji_ticket_private.hash(tok),nm,pn,mail,'affiliate_only','female','affiliate_only',0,0,0,NULL,'unverified_browser')
     RETURNING * INTO r;
    EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Data member sudah terdaftar atau konflik. Muat ulang dan periksa kembali.';
    END;
   END IF;
   -- Idempotent product enrollment; existing affiliate status, codes and payout
   -- identity state stay intact (including an affiliate deliberately disabled).
   INSERT INTO hajji_ticket_private.contest_enrollments(registration_id) VALUES(r.id) ON CONFLICT DO NOTHING;
   INSERT INTO hajji_ticket_private.affiliate_members(registration_id,requested_at,approved_at,active) VALUES(r.id,now(),now(),true) ON CONFLICT(registration_id) DO NOTHING;
   created_profile:=FOUND;
   SELECT coalesce(m.active,false) INTO affiliate_active FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id;
   affiliate_kind:=CASE WHEN r.program IN ('hajj','umrah') AND r.status='approved' THEN 'paid' ELSE 'contest' END;
   IF NOT existing_identity OR NOT already_registered OR created_profile THEN
    INSERT INTO hajji_ticket_private.audit(actor,action,registration_id) VALUES(u,'contest-manual-register',r.id);
   END IF;
   RETURN jsonb_build_object('ok',true,'id',r.id,'existing',existing_identity,'already_registered',already_registered,
    'affiliate_type',affiliate_kind,'active',coalesce(affiliate_active,false),'contest_registration_status','registered');
  END IF;
  IF op IS NULL OR op NOT IN ('issue','revoke','status','set-active') OR jsonb_typeof(data) IS DISTINCT FROM 'object' OR
     (op<>'status' AND data->'confirmed' IS DISTINCT FROM 'true'::jsonb) OR coalesce(data->>'id','') !~ '^HJ-[A-F0-9]{12}$' THEN
   RAISE EXCEPTION 'Konfirmasi admin diperlukan.';
  END IF;
  IF op='status' THEN SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=data->>'id';
  ELSE SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=data->>'id' FOR UPDATE; END IF;
  IF r.id IS NULL OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments ce WHERE ce.registration_id=r.id) THEN
   RAISE EXCEPTION 'Peserta Kontes tidak ditemukan.';
  END IF;
  IF op='set-active' THEN
   IF jsonb_typeof(data->'active') IS DISTINCT FROM 'boolean' OR
    EXISTS(SELECT 1 FROM jsonb_object_keys(data) AS x(key) WHERE x.key NOT IN ('id','active','confirmed')) THEN
    RAISE EXCEPTION 'Pilih status aktif peserta Kontes yang valid.';
   END IF;
   -- r was locked FOR UPDATE before this branch. Recheck the current row and
   -- live free entitlement: a participant upgraded to paid cannot be toggled here.
   IF r.access_suspended IS DISTINCT FROM false OR NOT
      ((r.program='affiliate_only' AND r.status='affiliate_only' AND r.amount=0) OR
       (r.program IN ('hajj','umrah') AND r.status IN ('pending','reported')))
      OR NOT hajji_ticket_private.contest_free_access(r.id) THEN
    RAISE EXCEPTION 'Akses peserta Kontes berubah atau tidak aktif. Muat ulang data.' USING errcode='42501';
   END IF;
   UPDATE hajji_ticket_private.affiliate_members
    SET active=(data->>'active')::boolean,
        approved_at=CASE WHEN (data->>'active')::boolean THEN coalesce(approved_at,now()) ELSE approved_at END
    WHERE registration_id=r.id RETURNING active INTO affiliate_active;
   IF NOT FOUND THEN RAISE EXCEPTION 'Profil Affiliate Kontes tidak ditemukan.'; END IF;
   INSERT INTO hajji_ticket_private.audit(actor,action,registration_id)
    VALUES(u,CASE WHEN affiliate_active THEN 'affiliate_approve' ELSE 'affiliate_disable' END,r.id);
   RETURN jsonb_build_object('ok',true,'id',r.id,'active',affiliate_active);
  END IF;
  IF op='status' THEN
   SELECT coalesce(m.active,false) INTO affiliate_active FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id;
   affiliate_kind:=CASE WHEN r.program IN ('hajj','umrah') AND r.status='approved' THEN 'paid' ELSE 'contest' END;
   IF affiliate_kind='paid' THEN
    magic_state:=CASE WHEN EXISTS(SELECT 1 FROM hajji_ticket_private.links l WHERE l.registration_id=r.id AND NOT l.revoked) THEN 'active'
      WHEN EXISTS(SELECT 1 FROM hajji_ticket_private.links l WHERE l.registration_id=r.id) THEN 'revoked' ELSE 'not_issued' END;
   ELSE
    magic_state:=CASE WHEN EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_links l WHERE l.registration_id=r.id AND NOT l.revoked) THEN 'active'
      WHEN EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_links l WHERE l.registration_id=r.id) THEN 'revoked' ELSE 'not_issued' END;
   END IF;
   RETURN jsonb_build_object('ok',true,'id',r.id,'affiliate_type',affiliate_kind,'active',coalesce(affiliate_active,false),
    'access_suspended',r.access_suspended,'magic_link_status',magic_state,'contest_registration_status','registered',
    'contest_registered_at',(SELECT ce.registered_at FROM hajji_ticket_private.contest_enrollments ce WHERE ce.registration_id=r.id));
  END IF;
  IF op='issue' THEN
   IF NOT hajji_ticket_private.contest_free_access(r.id) OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id AND m.active AND m.approved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Afiliasi Kontes tidak aktif atau merupakan member berbayar.';
   END IF;
  END IF;
  -- Explicit admin issuance/revocation also fences any older browser-only
  -- access for this registration. No global revocation or change of invoice.
  INSERT INTO hajji_ticket_private.contest_admin_magic_required(registration_id) VALUES(r.id) ON CONFLICT DO NOTHING;
  UPDATE hajji_ticket_private.contest_admin_magic_links SET revoked=true WHERE registration_id=r.id AND NOT revoked;
  INSERT INTO hajji_ticket_private.audit(actor,action,registration_id) VALUES(u,'contest-magic-'||op,r.id);
  IF op='revoke' THEN RETURN jsonb_build_object('ok',true); END IF;
  tok:=hajji_ticket_private.random_token();
  INSERT INTO hajji_ticket_private.contest_admin_magic_links(token_hash,registration_id,issued_by) VALUES(hajji_ticket_private.hash(tok),r.id,u);
  SELECT contest_group_url INTO grp FROM hajji_ticket_private.referral_settings WHERE id;
  RETURN jsonb_build_object('ok',true,'href','https://autojualan.biz.id/akses-member.html?access=contest#token='||tok,
    'group_url',CASE WHEN grp ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$' THEN grp ELSE NULL END);
 END $function$
;
-- Preserve a private SECURITY DEFINER function behind the authenticated RPC.
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_magic_admin(text,jsonb),public.autojualan_contest_magic_admin(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hajji_ticket_private.contest_magic_admin(text,jsonb),public.autojualan_contest_magic_admin(text,jsonb) TO authenticated;
