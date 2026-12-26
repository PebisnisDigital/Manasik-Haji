-- Apply alongside the Instagram connection-only migration, before enabling connection.
-- Preserves the deployed superadmin RPC and changes only the legacy campaign selector.
-- No data modifications, no campaign creation, no new publishing rights. Aborts on drift.
DO $igguard$
DECLARE
 fn text;
 old_predicate constant text := $old$and (p='both' or x.platform=p)$old$;
 new_predicate constant text := $new$and x.platform in ('threads','whatsapp') and (p='both' or x.platform=p)$new$;
BEGIN
 SELECT pg_get_functiondef('hajji_ticket_private.autojualan_admin(text,jsonb)'::regprocedure) INTO fn;
 IF position(new_predicate in fn) > 0 THEN
   RETURN;
 END IF;
 IF (length(fn) - length(replace(fn, old_predicate, ''))) <> length(old_predicate) THEN
   RAISE EXCEPTION 'AUTOJUALAN campaign selector changed; review Instagram guard before release';
 END IF;
 EXECUTE replace(fn, old_predicate, new_predicate);
END
$igguard$;
