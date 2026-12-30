-- Correct the stale connection-only gate in the authenticated member gateway.
-- Keep member, provider-identity, and per-account publication consent checks.
DO $migration$
DECLARE
  definition text;
  old_guard constant text := $old$if op='auto-activate' and c.platform='instagram' then return jsonb_build_object('error','Publikasi otomatis Instagram belum tersedia.');end if;$old$;
  new_guard constant text := $new$if op='auto-activate' and c.platform='instagram' then
  if c.status is distinct from 'connected' or c.disconnect_requested_at is not null
    or c.account_id is null or c.account_id!~'^[a-f0-9]{24}$'
    or c.provider_identity is null or c.provider_identity!~'^instagram:[a-f0-9]{64}$'
    or data->>'consent' is distinct from 'true'
    or data->>'ig_publication_consent' is distinct from 'true'
    or data->>'expected_account' is distinct from c.account_id
    or data->'target_ids' is distinct from '["reels"]'::jsonb then
    return jsonb_build_object('error','Konfirmasi akun dan izin publikasi 30 Reels diperlukan.');
  end if;
 end if;$new$;
BEGIN
  definition := pg_catalog.pg_get_functiondef('hajji_ticket_private.threads_gateway(text,text,text,jsonb)'::regprocedure);
  IF pg_catalog.md5(definition) <> 'b4f0e5c8198bafe7f5c3f729efc09185' OR
     pg_catalog.strpos(definition, old_guard) = 0 OR
     pg_catalog.length(definition)-pg_catalog.length(pg_catalog.replace(definition,old_guard,'')) <> pg_catalog.length(old_guard) THEN
    RAISE EXCEPTION 'Gateway definition changed; review before patching.';
  END IF;
  IF pg_catalog.md5(pg_catalog.pg_get_functiondef('hajji_ticket_private.autojualan_member(text,text,jsonb)'::regprocedure)) <> '28320d7fd0dbaca9105387fbaebc37eb' THEN
    RAISE EXCEPTION 'Instagram activation implementation not verified.';
  END IF;
  EXECUTE pg_catalog.replace(definition,old_guard,new_guard);
END
$migration$;
