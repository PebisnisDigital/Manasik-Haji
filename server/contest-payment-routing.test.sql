-- Transaction-local checks. The exception rolls back all synthetic rows.
DO $test$
DECLARE
 rid text:='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
 tok text:=hajji_ticket_private.random_token();
 ans jsonb;
BEGIN
 BEGIN
  INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,program,avatar,email,payment_method)
   VALUES(rid,hajji_ticket_private.hash(hajji_ticket_private.random_token()),'Routing Test','628'||left((random()*1e12)::bigint::text,10),'umrah','female',lower(rid)||'@example.invalid','transfer');
  INSERT INTO hajji_ticket_private.contest_enrollments(registration_id) VALUES(rid);
  INSERT INTO hajji_ticket_private.affiliate_members(registration_id,requested_at,approved_at,active) VALUES(rid,now(),now(),true);
  INSERT INTO hajji_ticket_private.contest_admin_magic_links(token_hash,registration_id,issued_by)
    VALUES(hajji_ticket_private.hash(tok),rid,gen_random_uuid());
  IF hajji_ticket_private.redeem_paid_contest(tok) IS NOT NULL OR NOT hajji_ticket_private.contest_free_access(rid) THEN RAISE EXCEPTION 'pending'; END IF;
  UPDATE hajji_ticket_private.registrations SET status='reported' WHERE id=rid;
  IF hajji_ticket_private.redeem_paid_contest(tok) IS NOT NULL OR NOT hajji_ticket_private.contest_free_access(rid) THEN RAISE EXCEPTION 'reported'; END IF;
  UPDATE hajji_ticket_private.registrations SET status='approved',approved=now() WHERE id=rid;
  ans:=hajji_ticket_private.redeem_paid_contest(tok);
  IF ans->>'next' IS DISTINCT FROM '/member-area' OR ans->>'memberAreaAccess' IS DISTINCT FROM 'paid' OR hajji_ticket_private.contest_free_access(rid) OR NOT EXISTS(
   SELECT 1 FROM hajji_ticket_private.sessions s JOIN hajji_ticket_private.links p ON p.token_hash=s.link_hash
    WHERE s.secret_hash=hajji_ticket_private.hash(ans->>'secret') AND p.registration_id=rid AND NOT p.revoked
  ) THEN RAISE EXCEPTION 'approved'; END IF;
  IF hajji_ticket_private.redeem_paid_contest(hajji_ticket_private.random_token()) IS NOT NULL THEN RAISE EXCEPTION 'invalid'; END IF;
  UPDATE hajji_ticket_private.registrations SET access_suspended=true WHERE id=rid;
  IF hajji_ticket_private.redeem_paid_contest(tok)->>'status' IS DISTINCT FROM 'denied' THEN RAISE EXCEPTION 'suspended'; END IF;
  UPDATE hajji_ticket_private.registrations SET access_suspended=false WHERE id=rid;
  BEGIN
   UPDATE hajji_ticket_private.links SET revoked=true WHERE registration_id=rid;
   IF hajji_ticket_private.redeem_paid_contest(tok)->>'status' IS DISTINCT FROM 'denied' THEN RAISE EXCEPTION 'member revoke'; END IF;
   RAISE EXCEPTION USING errcode='ZX002';
  EXCEPTION WHEN SQLSTATE 'ZX002' THEN NULL;
  END;
  UPDATE hajji_ticket_private.contest_admin_magic_links SET revoked=true WHERE registration_id=rid;
  IF hajji_ticket_private.redeem_paid_contest(tok) IS NOT NULL OR EXISTS(SELECT 1 FROM hajji_ticket_private.links WHERE registration_id=rid AND NOT revoked)
    THEN RAISE EXCEPTION 'contest revoke'; END IF;
  RAISE EXCEPTION USING errcode='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM hajji_ticket_private.registrations WHERE id=rid) THEN RAISE EXCEPTION 'test data persisted'; END IF;
END $test$;
