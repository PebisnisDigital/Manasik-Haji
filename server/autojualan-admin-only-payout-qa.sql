BEGIN;
DO $qa$
DECLARE admin_id uuid:=gen_random_uuid(); nonadmin_id uuid:=gen_random_uuid(); rid text:='HJ-'||upper(substr(md5(random()::text),1,12)); buyer text:='HJ-'||upper(substr(md5(random()::text),1,12)); token text:=repeat('c',64); session_secret text:=hajji_ticket_private.random_token(); ctx text:='qa-payout-'||rid; result jsonb; olddest jsonb; dest jsonb; p jsonb; qid uuid:=gen_random_uuid();
BEGIN
 INSERT INTO auth.users(id,raw_app_meta_data) VALUES(admin_id,'{"manasik_superadmin":"true"}'),(nonadmin_id,'{}');
 UPDATE hajji_ticket_private.settings SET gateway_hash=hajji_ticket_private.hash(token) WHERE id;
 INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,email,phone,program,avatar,status,amount,affiliate_signup_method)
 VALUES(rid,hajji_ticket_private.hash(session_secret),'QA Synthetic Affiliate',lower(rid)||'@example.invalid','628'||substr(regexp_replace(md5(rid),'[^0-9]','','g')||'00000000000',1,10),'affiliate_only','male','affiliate_only',0,'unverified_browser');
 INSERT INTO hajji_ticket_private.affiliate_members(registration_id,approved_at,active) VALUES(rid,now(),true) ON CONFLICT(registration_id) DO UPDATE SET approved_at=now(),active=true;
 INSERT INTO hajji_ticket_private.contest_enrollments(registration_id) VALUES(rid) ON CONFLICT DO NOTHING;
 INSERT INTO hajji_ticket_private.contest_admin_magic_links(token_hash,registration_id,issued_by) VALUES(hajji_ticket_private.hash(rid),rid,admin_id);
 INSERT INTO hajji_ticket_private.contest_admin_magic_sessions(secret_hash,link_hash) VALUES(hajji_ticket_private.hash(session_secret),hajji_ticket_private.hash(rid));
 INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,program,avatar,status,amount,approved,referrer_id,referral_commission)
 VALUES(buyer,md5(buyer),'QA Buyer','628'||substr(regexp_replace(md5(buyer),'[^0-9]','','g')||'00000000000',1,10),'hajj','male','approved',100000,now(),rid,30000);
 result:=hajji_ticket_private.gateway(token,'affiliate-bank-save',session_secret,ctx,'{"bank":"QA BANK","holder":"QA USER","account":"01234567890"}');
 IF result->'affiliate'->>'can_save_bank'<>'true' OR result->'affiliate'->>'can_withdraw'<>'false' OR result->'affiliate'->'bank_profile'->>'masked_account'<>'•••• 7890' OR position('01234567890' in result::text)>0 THEN RAISE EXCEPTION 'Bank save/masking mismatch'; END IF;
 -- Member cannot withdraw by old UI or direct RPC; verify denial by distinct error code.
 BEGIN
  PERFORM hajji_ticket_private.gateway(token,'affiliate-withdraw',session_secret,ctx,'{"amount":5000}');
  RAISE EXCEPTION 'Member withdrawal accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',nonadmin_id::text,true);
 BEGIN
  PERFORM hajji_ticket_private.referral_admin('payout-bank-get',jsonb_build_object('id',rid));
  RAISE EXCEPTION 'Nonadmin bank read accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',admin_id::text,true);
 olddest:=hajji_ticket_private.referral_admin('payout-bank-get',jsonb_build_object('id',rid));
 IF olddest->'bank_profile'->>'account'<>'01234567890' OR (olddest->>'available')::int<>30000 THEN RAISE EXCEPTION 'Admin bank lookup mismatch'; END IF;
 -- Update a previously established bank profile without identity verification.
 UPDATE hajji_ticket_private.affiliate_bank_profiles SET pending_identity=false WHERE registration_id=rid;
 PERFORM hajji_ticket_private.gateway(token,'affiliate-bank-save',session_secret,ctx,'{"bank":"QA BANK II","holder":"QA USER","account":"09876543210"}');
 dest:=hajji_ticket_private.referral_admin('payout-bank-get',jsonb_build_object('id',rid));
 IF dest->'bank_profile'->>'account'<>'09876543210' THEN RAISE EXCEPTION 'Bank edit failed'; END IF;
 p:=jsonb_build_object('id',rid,'amount',20000,'request_id',qid,'bank_version',dest->'bank_profile'->'updated_at','confirmed',true);
 BEGIN
  PERFORM hajji_ticket_private.referral_admin('payout-record-quick',p||'{"confirmed":false}'::jsonb);
  RAISE EXCEPTION 'Unconfirmed transfer recorded' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN
  PERFORM hajji_ticket_private.referral_admin('payout-record-quick',p||'{"bank_version":"2000-01-01T00:00:00Z"}'::jsonb);
  RAISE EXCEPTION 'Stale account accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN
  PERFORM hajji_ticket_private.referral_admin('payout-record-quick',p||'{"amount":30001}'::jsonb);
  RAISE EXCEPTION 'Overdraw recorded' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM hajji_ticket_private.referral_admin('payout-record-quick',p);
 PERFORM hajji_ticket_private.referral_admin('payout-record-quick',p);
 IF (SELECT count(*) FROM hajji_ticket_private.affiliate_withdrawals WHERE registration_id=rid)<>1 OR (hajji_ticket_private.affiliate_wallet(rid)->>'available')::int<>10000 OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_withdrawals WHERE id=qid AND account='09876543210' AND status='paid' AND amount=20000) OR EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members WHERE registration_id=rid AND contest_identity_verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Manual admin payout mismatch'; END IF;
END
$qa$;
ROLLBACK;
