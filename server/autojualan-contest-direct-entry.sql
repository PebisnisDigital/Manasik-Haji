-- Contest group is intentionally open. Account sessions remain private.
-- No new or repeated contest Magic Links; paid ticket Magic Links are unchanged.
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_access(k text, op text, secret text, ip text, token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE cfg hajji_ticket_private.settings; group_url text;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN
  RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501';
 END IF;
 IF op IS DISTINCT FROM 'group' THEN RETURN jsonb_build_object('status','denied'); END IF;
 SELECT contest_group_url INTO group_url FROM hajji_ticket_private.referral_settings WHERE id;
 RETURN jsonb_build_object('status','ok','url',CASE WHEN group_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$' THEN group_url ELSE NULL END);
END $fn$;
-- The old publicly executable RPC remains retired. The new server adapter calls
-- the existing capability-gated wrapper, which exposes only the invite URL.
REVOKE EXECUTE ON FUNCTION public.autojualan_contest_group() FROM PUBLIC,anon,authenticated;
