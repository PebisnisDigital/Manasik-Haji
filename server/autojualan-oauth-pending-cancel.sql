-- An already closed and provider-removed historical post remains uncertain for audit.
-- It must not prevent an unrelated, unclaimed OAuth attempt from being cancelled.
-- Do not alter any plan/campaign rows, existing provider account, or publication state.
DO $migration$
DECLARE source text; old_guard text; new_guard text;
BEGIN
 source:=pg_get_functiondef('hajji_ticket_private.threads_gateway(text,text,text,jsonb)'::regprocedure);
 old_guard:=$old$exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=rid and q.delivery_state in ('draft','sending','uncertain','scheduled','publishing','cancelling'))$old$;
 new_guard:=$new$exists(select 1 from hajji_ticket_private.autojualan_plan q where q.registration_id=rid and q.delivery_state in ('draft','sending','uncertain','scheduled','publishing','cancelling')
    and not (q.delivery_state='uncertain' and c.status='pending' and c.platform in ('instagram','threads') and c.account_id is null and c.provider_identity is null and c.provider_session is null
      and q.repliz_id is not null and q.account_snapshot is not null and q.delivery_note is not distinct from 'Akun dihapus dari Repliz; status publikasi yang sudah berjalan mungkin belum diketahui.'
      and exists(select 1 from hajji_ticket_private.autojualan_campaigns historical where historical.id=q.campaign_id and historical.auto_registration_id=rid and historical.dispatch_state='paused' and historical.auto_closed_at is not null and historical.auto_closed_at<c.updated_at)))$new$;
 IF strpos(source,new_guard)>0 THEN RETURN; END IF;
 IF (length(source)-length(replace(source,old_guard,'')))/length(old_guard)<>2 THEN RAISE EXCEPTION 'Pending and cancel guard changed; review source.'; END IF;
 EXECUTE replace(source,old_guard,new_guard);
END
$migration$;
