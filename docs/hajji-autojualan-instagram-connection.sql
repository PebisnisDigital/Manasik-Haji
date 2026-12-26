-- Instagram connection only. No publishing/campaign/plan schema expansion.
-- Apply AFTER hajji-autojualan-instagram-admin-safety.sql and worker guard code deployment.
-- Run as a transaction; exact source anchors fail closed if baseline drifted.
begin;
alter table hajji_ticket_private.threads_connections
 drop constraint threads_connections_platform_check,
 add constraint threads_connections_platform_check check(platform in ('threads','whatsapp','instagram')),
 add column ig_reconnect_state_hash text,
 add column ig_reconnect_session_hash text,
 add column ig_reconnect_expires_at timestamptz,
 add column ig_reconnect_claimed boolean not null default false;
alter table hajji_ticket_private.autojualan_capacity_waitlist
 drop constraint autojualan_capacity_waitlist_platform_check,
 add constraint autojualan_capacity_waitlist_platform_check check(platform in ('threads','whatsapp','instagram'));

do $migration$
declare source text; previous text;
begin
 source:=pg_get_functiondef('hajji_ticket_private.threads_gateway(text,text,text,jsonb)'::regprocedure);
 previous:=source;
 source:=replace(source,$old$if p not in ('threads','whatsapp')$old$,$new$if p not in ('threads','whatsapp','instagram')$new$);
 if source=previous or (length(source)-length(previous))<>24 then raise exception 'Instagram gateway platform anchors changed';end if;
 previous:=source;
 source:=replace(source,$old$if p<>'threads' then return jsonb_build_object('error','Platform tidak sesuai.');end if;$old$,$new$if p not in ('threads','instagram') then return jsonb_build_object('error','Platform tidak sesuai.');end if;
  if p='instagram' and c.expires_at is null then return jsonb_build_object('error','Otorisasi tidak valid.');end if;$new$);
 if source=previous then raise exception 'Instagram gateway claim anchor changed';end if;
 previous:=source;
 source:=replace(source,$old$c.platform='threads' and c.expires_at<=now()$old$,$new$c.platform in ('threads','instagram') and c.expires_at<=now()$new$);
 if source=previous then raise exception 'Instagram gateway expiry anchor changed';end if;
 previous:=source;
 source:=replace(source,$old$'account_id',c.account_id,'username',c.username,'targets'$old$,$new$'account_id',c.account_id,'username',c.username,'provider_identity',case when c.platform='instagram' then c.provider_identity end,'targets'$new$);
 if source=previous then raise exception 'Instagram gateway status anchor changed';end if;
 previous:=source;
 source:=replace(source,$old$update hajji_ticket_private.threads_connections set account_id=aid,username=left(data->>'username',100),status='connected',session_hash=null,provider_session=null,updated_at=now() where registration_id=rid;$old$,$new$if p='instagram' then
   if ident is null or ident!~'^instagram:[a-f0-9]{64}$' then return jsonb_build_object('error','Identitas Instagram tidak valid.');end if;
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ident,48173));
   if exists(select 1 from hajji_ticket_private.threads_connections where provider_identity=ident and registration_id<>rid) then return jsonb_build_object('error','Akun Instagram digunakan member lain.');end if;
  end if;
  update hajji_ticket_private.threads_connections set account_id=aid,username=left(data->>'username',100),status='connected',session_hash=null,provider_session=null,provider_identity=case when p='instagram' then ident else provider_identity end,updated_at=now() where registration_id=rid;$new$);
 if source=previous then raise exception 'Instagram gateway finish anchor changed';end if;
 previous:=source;
 source:=replace(source,$old$if op in ('auto-status','auto-activate','auto-stop') then begin$old$,$new$if op='auto-activate' and c.platform='instagram' then return jsonb_build_object('error','Publikasi otomatis Instagram belum tersedia.');end if;
 if op in ('auto-status','auto-activate','auto-stop') then begin$new$);
 if source=previous then raise exception 'Instagram publication guard anchor changed';end if;
 previous:=source;
 source:=replace(source,$old$if op='capacity-wait' then$old$,$new$-- Instagram reconnect uses a separate one-use, member-session-bound flow.
 if op in ('ig-reconnect-start','ig-reconnect-cancel','ig-reconnect-claim','ig-reconnect-finish') then
  if p<>'instagram' or c.platform is distinct from 'instagram' or c.status is distinct from 'connected' or c.disconnect_requested_at is not null or c.account_id is null or c.account_id!~'^[a-f0-9]{24}$' or c.provider_identity is null or c.provider_identity!~'^instagram:[a-f0-9]{64}$' or st is null or st!~'^[a-f0-9]{64}$' then return jsonb_build_object('error','Sesi akun Instagram lama tidak valid.');end if;
  if op='ig-reconnect-start' then
   if data->>'consent' is distinct from 'true' or aid is distinct from c.account_id or ident is distinct from c.provider_identity or (c.ig_reconnect_claimed and c.ig_reconnect_expires_at>now()) then return jsonb_build_object('error','Koneksi berubah atau sedang diproses.');end if;
   update hajji_ticket_private.threads_connections set ig_reconnect_state_hash=hajji_ticket_private.hash(st),ig_reconnect_session_hash=sh,ig_reconnect_expires_at=now()+interval '10 minutes',ig_reconnect_claimed=false where registration_id=rid;
   return jsonb_build_object('ok',true);
  end if;
  if c.ig_reconnect_state_hash is distinct from hajji_ticket_private.hash(st) or c.ig_reconnect_session_hash is distinct from sh or c.ig_reconnect_expires_at is null or c.ig_reconnect_expires_at<=now() then return jsonb_build_object('error','Otorisasi kedaluwarsa atau tidak valid.');end if;
  if op='ig-reconnect-claim' then
   if c.ig_reconnect_claimed then return jsonb_build_object('error','Otorisasi sudah digunakan.');end if;
   update hajji_ticket_private.threads_connections set ig_reconnect_claimed=true,ig_reconnect_expires_at=now()+interval '2 minutes' where registration_id=rid;
   return jsonb_build_object('account_id',c.account_id,'identity',c.provider_identity);
  end if;
  if op='ig-reconnect-cancel' and c.ig_reconnect_claimed then return jsonb_build_object('error','Koneksi sedang diproses.');end if;
  if op='ig-reconnect-finish' and (not c.ig_reconnect_claimed or aid is distinct from c.account_id or ident is distinct from c.provider_identity or data->>'success' is null or data->>'success' not in ('true','false')) then return jsonb_build_object('error','Hasil koneksi tidak valid.');end if;
  update hajji_ticket_private.threads_connections set ig_reconnect_state_hash=null,ig_reconnect_session_hash=null,ig_reconnect_expires_at=null,ig_reconnect_claimed=false,username=case when op='ig-reconnect-finish' and data->>'success'='true' then left(data->>'username',100) else username end,updated_at=now() where registration_id=rid;
  return jsonb_build_object('ok',true);
 end if;
 if op='capacity-wait' then$new$);
 if source=previous then raise exception 'Instagram reconnect anchor changed';end if;
 previous:=source;
 source:=replace(source,$old$elsif op='disconnect_begin' then$old$,$new$elsif op='disconnect_begin' then
  if c.platform='instagram' and c.ig_reconnect_claimed and c.ig_reconnect_expires_at>now() then return jsonb_build_object('error','Koneksi ulang sedang diproses.');end if;$new$);
 if source=previous then raise exception 'Instagram disconnect guard anchor changed';end if;
 execute source;
 -- Defense in depth: prevent direct internal autojualan_member activation.
 source:=pg_get_functiondef('hajji_ticket_private.autojualan_member(text,text,jsonb)'::regprocedure);
 previous:=source;
 source:=replace(source,$old$if not hajji_ticket_private.autojualan_allowed(rid) then$old$,$new$if exists(select 1 from hajji_ticket_private.threads_connections where registration_id=rid and platform='instagram') then raise exception 'Publikasi otomatis Instagram belum tersedia.';end if;
 if not hajji_ticket_private.autojualan_allowed(rid) then$new$);
 if source=previous then raise exception 'Instagram auto-member guard anchor changed';end if;
 execute source;
end
$migration$;
notify pgrst,'reload schema';
commit;

