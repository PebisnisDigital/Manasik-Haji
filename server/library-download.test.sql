-- Synthetic role fixtures roll back before the block completes.
DO $test$
DECLARE cap text:=hajji_ticket_private.random_token(); sec text:=hajji_ticket_private.random_token(); tag text:=replace(gen_random_uuid()::text,'-',''); rid text:='HJ-'||upper(left(tag,12)); result jsonb; free jsonb; book text; 
BEGIN BEGIN
 UPDATE hajji_ticket_private.settings SET gateway_hash=hajji_ticket_private.hash(cap) WHERE id;
 IF public.autojualan_library_pdf(cap,'','qa','ref-10') IS NOT NULL THEN RAISE EXCEPTION 'guest allowed'; END IF;
 free:=hajji_ticket_private.affiliate_register_auto(cap,'pdf-qa-'||tag,jsonb_build_object('name','QA Free '||tag,'email',tag||'@example.invalid','phone','628'||lpad((floor(random()*1e10)::bigint)::text,10,'0')));
 IF free->>'secret' IS NULL THEN RAISE EXCEPTION 'free fixture failed'; END IF;
 IF public.autojualan_library_pdf(cap,free->>'secret','pdf-qa','ref-10') IS NOT NULL THEN RAISE EXCEPTION 'free allowed'; END IF;
 INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,email,phone,program,avatar,payment_method,amount,discount,status,approved)
 VALUES(rid,hajji_ticket_private.hash(sec),'QA Paid '||tag,'paid-'||tag||'@example.invalid','628'||lpad((floor(random()*1e10)::bigint)::text,10,'0'),'hajj','female','transfer',100000,0,'approved',now());
 FOREACH book IN ARRAY ARRAY['ref-10','passive-income'] LOOP
  result:=public.autojualan_library_pdf(cap,sec,'pdf-qa',book);
  IF result IS NULL OR (result->>'size')::int IS DISTINCT FROM (SELECT expected_size FROM hajji_ticket_private.library_pdf_assets WHERE book_id=book) OR decode(result->>'data','base64') IS DISTINCT FROM (SELECT bytes FROM hajji_ticket_private.library_pdf_assets WHERE book_id=book) THEN RAISE EXCEPTION 'paid mismatch'; END IF;
 END LOOP;
 IF public.autojualan_library_pdf(cap,sec,'qa','whatsapp') IS NOT NULL THEN RAISE EXCEPTION 'unauthorized book allowed'; END IF;
 UPDATE hajji_ticket_private.registrations SET access_suspended=true WHERE id=rid;
 IF public.autojualan_library_pdf(cap,sec,'qa','ref-10') IS NOT NULL THEN RAISE EXCEPTION 'suspended allowed'; END IF;
 BEGIN PERFORM public.autojualan_library_pdf(repeat('a',64),sec,'qa','ref-10'); RAISE EXCEPTION 'invalid cap allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE EXCEPTION 'QA_ROLLBACK' USING ERRCODE='P7777';
 EXCEPTION WHEN SQLSTATE 'P7777' THEN RAISE NOTICE 'QA PASS'; END;
END $test$;
