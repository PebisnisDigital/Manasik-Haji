-- Transaction-local functional QA. No real customer, payment or payout is made.
DO $test$
DECLARE
 k text:=hajji_ticket_private.random_token(); ip text:='self-qa-'||gen_random_uuid()::text;
 free_id text; paid_id text; buyer_id text; sec text; client jsonb; created jsonb; checkout jsonb;
 offer jsonb; purchase jsonb; w jsonb; inviter text; expected_ref integer; expected_self integer;
 bank text; label text; purchase_code text; tag text; scenario integer; vamount integer;
 baseline bigint:=hajji_ticket_private.contest_self_earned(NULL); previous_ref_total bigint;
 before_ref bigint; all_generated text[]:='{}';
BEGIN
 BEGIN
  -- Changes to gateway/config, synthetic identities, approvals and rate buckets
  -- are entirely contained in the exception subtransaction below.
  UPDATE hajji_ticket_private.settings SET gateway_hash=hajji_ticket_private.hash(k) WHERE id;
  UPDATE hajji_ticket_private.referral_settings SET enabled=true,free_commission_percent=30,commission_percent=50 WHERE id;
  SELECT value->>'id' INTO bank FROM jsonb_array_elements(hajji_ticket_private.gateway(k,'get','',ip,'{}')->'ticket'->'bank_options') LIMIT 1;
  IF bank IS NULL THEN RAISE EXCEPTION 'QA bank missing'; END IF;
  tag:=replace(gen_random_uuid()::text,'-','');
  client:=jsonb_build_object('name','QA Free '||tag,'email',tag||'@example.invalid','phone','628'||lpad((floor(random()*1e10)::bigint)::text,10,'0'));
  created:=hajji_ticket_private.affiliate_register_auto(k,ip||'-free',client);
  free_id:=hajji_ticket_private.gateway(k,'get',created->>'secret',ip,'{}')#>>'{registration,id}';
  IF free_id IS NULL THEN RAISE EXCEPTION 'QA free inviter failed'; END IF;
  tag:=replace(gen_random_uuid()::text,'-','');
  paid_id:='HJ-'||upper(left(tag,12));
  INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,email,phone,program,avatar,payment_method,amount,discount,status,approved)
   VALUES(paid_id,hajji_ticket_private.hash(hajji_ticket_private.random_token()),'QA Paid '||tag,tag||'@example.invalid','628'||lpad((floor(random()*1e10)::bigint)::text,10,'0'),'hajj','female','transfer',100000,0,'approved',now());
  all_generated:=ARRAY[free_id,paid_id];
  FOR scenario IN 1..4 LOOP
   inviter:=CASE scenario WHEN 1 THEN NULL WHEN 2 THEN free_id WHEN 3 THEN paid_id ELSE free_id END;
   tag:=replace(gen_random_uuid()::text,'-','');
   client:=jsonb_build_object('name','QA Buyer '||tag,'email',tag||'@example.invalid','phone','628'||lpad((floor(random()*1e10)::bigint)::text,10,'0'));
   created:=hajji_ticket_private.affiliate_register_auto(k,ip||'-'||scenario,client||CASE WHEN inviter IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('referral_code',inviter) END);
   sec:=created->>'secret';
   buyer_id:=hajji_ticket_private.gateway(k,'get',sec,ip,'{}')#>>'{registration,id}';
   IF buyer_id IS NULL THEN RAISE EXCEPTION 'QA signup failed scenario %',scenario; END IF;
   all_generated:=array_append(all_generated,buyer_id);
   UPDATE hajji_ticket_private.affiliate_members SET parent_coupon_code='MAUCUAN' WHERE registration_id IN (buyer_id,free_id,paid_id);
   purchase_code:=CASE WHEN scenario=4 THEN paid_id ELSE buyer_id END;
   offer:=hajji_ticket_private.quote_coupon(purchase_code);
   vamount:=(offer->>'amount')::integer;
   expected_self:=CASE WHEN scenario=4 THEN 0 ELSE vamount*30/100 END;
   expected_ref:=CASE WHEN scenario=1 THEN 0 WHEN scenario=3 THEN vamount*50/100 ELSE vamount*30/100 END;
   before_ref:=CASE WHEN inviter IS NULL THEN 0 ELSE (hajji_ticket_private.affiliate_wallet(inviter)->>'earned')::bigint END;
   purchase:=client||jsonb_build_object('contest_id',buyer_id,'consent',true,'program','hajj','avatar','female','method','transfer','bank_id',bank,'coupon',purchase_code,'expected_amount',vamount);
   checkout:=hajji_ticket_private.contest_checkout(k,sec,ip,purchase);
   IF checkout#>>'{registration,status}' IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'QA checkout failed scenario % (failure %)',scenario,checkout->>'failure'; END IF;
   IF NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_purchases p JOIN hajji_ticket_private.registrations r ON r.id=p.registration_id WHERE p.registration_id=buyer_id AND p.self_commission=expected_self AND p.self_base_amount=vamount AND p.locked_inviter_id IS NOT DISTINCT FROM inviter AND r.referrer_id IS NOT DISTINCT FROM inviter AND r.referral_commission=expected_ref) THEN RAISE EXCEPTION 'QA award snapshot mismatch scenario %',scenario; END IF;
   IF (hajji_ticket_private.affiliate_wallet(buyer_id)->>'earned')::bigint<>0 THEN RAISE EXCEPTION 'QA pending earned'; END IF;
   IF inviter IS NOT NULL AND (hajji_ticket_private.affiliate_wallet(inviter)->>'earned')::bigint<>before_ref THEN RAISE EXCEPTION 'QA pending ref earned'; END IF;
   IF hajji_ticket_private.contest_checkout(k,sec,ip,purchase)->>'failure' IS DISTINCT FROM 'session' THEN RAISE EXCEPTION 'QA replay not blocked'; END IF;
   IF scenario=1 THEN
    -- Renew one expired invoice using the same authorized invoice session.
    UPDATE hajji_ticket_private.registrations SET checkout_expires_at=now()-interval '1 minute' WHERE id=buyer_id;
    checkout:=hajji_ticket_private.gateway(k,'create',checkout->>'secret',ip,
      purchase||jsonb_build_object('renew_id',buyer_id,'renew_until',(SELECT checkout_expires_at FROM hajji_ticket_private.registrations WHERE id=buyer_id)));
    IF checkout#>>'{registration,status}' IS DISTINCT FROM 'pending'
       OR (SELECT self_commission FROM hajji_ticket_private.contest_purchases WHERE registration_id=buyer_id)<>expected_self
    THEN RAISE EXCEPTION 'QA renewal snapshot mismatch'; END IF;
   END IF;
   UPDATE hajji_ticket_private.registrations SET status='approved',approved=now() WHERE id=buyer_id;
   UPDATE hajji_ticket_private.registrations SET status='approved' WHERE id=buyer_id;
   w:=hajji_ticket_private.affiliate_wallet(buyer_id);
   IF (w->>'earned')::bigint<>expected_self OR (w->>'self_purchase_earned')::bigint<>expected_self OR (w->>'referral_earned')::bigint<>0 THEN RAISE EXCEPTION 'QA self wallet mismatch scenario %',scenario; END IF;
   IF inviter IS NOT NULL AND (hajji_ticket_private.affiliate_wallet(inviter)->>'earned')::bigint<>before_ref+expected_ref THEN RAISE EXCEPTION 'QA ref wallet mismatch scenario %',scenario; END IF;
  END LOOP;
  RAISE EXCEPTION USING errcode='ZX071';
 EXCEPTION WHEN SQLSTATE 'ZX071' THEN NULL;
 END;
 IF hajji_ticket_private.contest_self_earned(NULL)<>baseline OR EXISTS(SELECT 1 FROM hajji_ticket_private.registrations WHERE id=ANY(all_generated)) THEN RAISE EXCEPTION 'Synthetic rows persisted'; END IF;
END $test$;
