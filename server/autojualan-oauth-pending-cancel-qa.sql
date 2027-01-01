BEGIN;
-- Run only inside a transaction that rolls back; no live account, provider call or new post.
DO $qa$
DECLARE k text:=hajji_ticket_private.random_token(); sec text:=hajji_ticket_private.random_token(); rid text:='HJ-'||upper(substr(md5(random()::text),1,12)); cid uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid(); r jsonb; old_account text:=substr(md5(random()::text),1,24); old_schedule text:=substr(md5(random()::text),1,24);
BEGIN
 UPDATE hajji_ticket_private.settings SET gateway_hash=hajji_ticket_private.hash(k) WHERE id;
 INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,program,avatar,status,amount,approved)
 VALUES(rid,hajji_ticket_private.hash(sec),'QA Pending OAuth','628'||substr(regexp_replace(md5(rid),'[^0-9]','','g')||'00000000000',1,10),'hajj','male','approved',100000,now());
 INSERT INTO hajji_ticket_private.autojualan_campaigns(id,name,platform,start_date,duration,threads_daily,whatsapp_daily,destination,dispatch_state,auto_registration_id,auto_target_id,auto_closed_at)
 VALUES(cid,'QA closed Threads','threads',current_date-20,1,1,1,'threads','paused',rid,'feed',now()-interval '1 day');
 INSERT INTO hajji_ticket_private.autojualan_plan(id,campaign_id,registration_id,member_name,platform,target_id,target_name,content_title,body,schedule_at,account_snapshot,delivery_state,delivery_note,repliz_id)
 VALUES(pid,cid,rid,'QA Pending OAuth','threads','feed','Feed','QA','QA',now()-interval '20 days',old_account,'uncertain','Akun dihapus dari Repliz; status publikasi yang sudah berjalan mungkin belum diketahui.',old_schedule);
 INSERT INTO hajji_ticket_private.threads_connections(registration_id,status,platform,state_hash,session_hash,expires_at) VALUES(rid,'pending','instagram',hajji_ticket_private.hash(k),hajji_ticket_private.hash(sec),now()+interval '10 minutes');
 -- Confirmed closed historical uncertainty no longer blocks member explicitly cancelling.
 r:=hajji_ticket_private.threads_gateway(k,'cancel-pending',sec,'{"confirm":true,"platform":"instagram"}');
 IF r->>'status' IS DISTINCT FROM 'none' OR EXISTS(select 1 from hajji_ticket_private.threads_connections where registration_id=rid) OR NOT EXISTS(select 1 from hajji_ticket_private.autojualan_plan where id=pid and delivery_state='uncertain') THEN RAISE EXCEPTION 'Closed-history cancellation failed';END IF;
 -- Expired unclaimed attempt also clears automatically, without changing history.
 INSERT INTO hajji_ticket_private.threads_connections(registration_id,status,platform,expires_at) VALUES(rid,'pending','instagram',now()-interval '1 minute');
 r:=hajji_ticket_private.threads_gateway(k,'status',sec,'{}');
 IF r->>'status' IS DISTINCT FROM 'none' OR EXISTS(select 1 from hajji_ticket_private.threads_connections where registration_id=rid) THEN RAISE EXCEPTION 'Expired cleanup failed';END IF;
 -- Even a closed campaign's scheduled/publishing/uncertain without removal proof still blocks.
 INSERT INTO hajji_ticket_private.threads_connections(registration_id,status,platform,expires_at) VALUES(rid,'pending','instagram',now()+interval '10 minutes');
 UPDATE hajji_ticket_private.autojualan_plan SET delivery_state='scheduled' WHERE id=pid;
 r:=hajji_ticket_private.threads_gateway(k,'cancel-pending',sec,'{"confirm":true,"platform":"instagram"}');
 IF r->>'error' IS NULL OR NOT EXISTS(select 1 from hajji_ticket_private.threads_connections where registration_id=rid) THEN RAISE EXCEPTION 'Unsafe scheduled cancel accepted';END IF;
 UPDATE hajji_ticket_private.autojualan_plan SET delivery_state='uncertain',delivery_note='Other uncertain result' WHERE id=pid;
 r:=hajji_ticket_private.threads_gateway(k,'cancel-pending',sec,'{"confirm":true,"platform":"instagram"}');
 IF r->>'error' IS NULL OR NOT EXISTS(select 1 from hajji_ticket_private.threads_connections where registration_id=rid) THEN RAISE EXCEPTION 'Unproven uncertainty accepted';END IF;
 UPDATE hajji_ticket_private.autojualan_plan SET delivery_note='Akun dihapus dari Repliz; status publikasi yang sudah berjalan mungkin belum diketahui.' WHERE id=pid;
 UPDATE hajji_ticket_private.autojualan_campaigns SET auto_closed_at=null WHERE id=cid;
 r:=hajji_ticket_private.threads_gateway(k,'cancel-pending',sec,'{"confirm":true,"platform":"instagram"}');
 IF r->>'error' IS NULL THEN RAISE EXCEPTION 'Open campaign accepted';END IF;
 UPDATE hajji_ticket_private.autojualan_campaigns SET auto_closed_at=now()-interval '1 day' WHERE id=cid;
 UPDATE hajji_ticket_private.threads_connections SET status='processing' WHERE registration_id=rid;
 r:=hajji_ticket_private.threads_gateway(k,'cancel-pending',sec,'{"confirm":true,"platform":"instagram"}');
 IF r->>'error' IS NULL THEN RAISE EXCEPTION 'Processing OAuth accepted';END IF;
 UPDATE hajji_ticket_private.threads_connections SET status='connected',account_id=old_account WHERE registration_id=rid;
 r:=hajji_ticket_private.threads_gateway(k,'cancel-pending',sec,'{"confirm":true,"platform":"instagram"}');
 IF r->>'error' IS NULL THEN RAISE EXCEPTION 'Connected account accepted';END IF;
END
$qa$;

ROLLBACK;
