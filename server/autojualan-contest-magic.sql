-- Admin-issued reusable private Magic Link for Kontes 50 Juta.
-- No paid link mutation, payment status change, email or contact-only login.
CREATE TABLE IF NOT EXISTS hajji_ticket_private.contest_admin_magic_links(
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 registration_id text NOT NULL REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 issued_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS contest_admin_magic_one_active ON hajji_ticket_private.contest_admin_magic_links(registration_id) WHERE NOT revoked;
CREATE TABLE IF NOT EXISTS hajji_ticket_private.contest_admin_magic_sessions(
 secret_hash text PRIMARY KEY CHECK(secret_hash ~ '^[a-f0-9]{64}$'),
 link_hash text NOT NULL REFERENCES hajji_ticket_private.contest_admin_magic_links(token_hash) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '365 days'
);
CREATE INDEX IF NOT EXISTS contest_admin_magic_session_link ON hajji_ticket_private.contest_admin_magic_sessions(link_hash);
CREATE TABLE IF NOT EXISTS hajji_ticket_private.contest_admin_magic_required(
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE hajji_ticket_private.contest_admin_magic_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE hajji_ticket_private.contest_admin_magic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE hajji_ticket_private.contest_admin_magic_required ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.contest_admin_magic_links,hajji_ticket_private.contest_admin_magic_sessions,hajji_ticket_private.contest_admin_magic_required FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION hajji_ticket_private.mark_new_contest_admin_magic_required()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
 BEGIN
  INSERT INTO hajji_ticket_private.contest_admin_magic_required(registration_id) VALUES(NEW.registration_id) ON CONFLICT DO NOTHING;
  RETURN NEW;
 END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.mark_new_contest_admin_magic_required() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS contest_admin_magic_required_on_enrollment ON hajji_ticket_private.contest_enrollments;
CREATE TRIGGER contest_admin_magic_required_on_enrollment AFTER INSERT ON hajji_ticket_private.contest_enrollments
 FOR EACH ROW EXECUTE FUNCTION hajji_ticket_private.mark_new_contest_admin_magic_required();
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_magic_role(r hajji_ticket_private.registrations)
 RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT jsonb_build_object('registration',jsonb_build_object('id',(r).id,'name',(r).name,'program',(r).program,'avatar',(r).avatar,'status',(r).status,'access_suspended',false),
 'memberAreaAccess','affiliate_only','contestRegistration',jsonb_build_object('status','registered','product','contest_50juta'))
 $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_magic_role(hajji_ticket_private.registrations) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION hajji_ticket_private.contest_magic_admin(op text,data jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
 DECLARE u uuid:=auth.uid(); r hajji_ticket_private.registrations; tok text; grp text;
 BEGIN
  IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=u AND raw_app_meta_data->>'manasik_superadmin'='true') THEN
   RAISE EXCEPTION 'Akses superadmin diperlukan.' USING errcode='42501';
  END IF;
  IF op IS NULL OR op NOT IN ('issue','revoke') OR jsonb_typeof(data) IS DISTINCT FROM 'object' OR data->'confirmed' IS DISTINCT FROM 'true'::jsonb OR coalesce(data->>'id','') !~ '^HJ-[A-F0-9]{12}$' THEN
   RAISE EXCEPTION 'Konfirmasi admin diperlukan.';
  END IF;
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=data->>'id' FOR UPDATE;
  IF r.id IS NULL OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments ce WHERE ce.registration_id=r.id) THEN
   RAISE EXCEPTION 'Peserta Kontes tidak ditemukan.';
  END IF;
  IF op='issue' THEN
   IF NOT hajji_ticket_private.contest_free_access(r.id) OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id AND m.active AND m.approved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Afiliasi Kontes tidak aktif atau merupakan member berbayar.';
   END IF;
  END IF;
  -- Explicit admin issuance/revocation also fences any older browser-only
  -- access for this registration. No global revocation or change of invoice.
  INSERT INTO hajji_ticket_private.contest_admin_magic_required(registration_id) VALUES(r.id) ON CONFLICT DO NOTHING;
  UPDATE hajji_ticket_private.contest_admin_magic_links SET revoked=true WHERE registration_id=r.id AND NOT revoked;
  INSERT INTO hajji_ticket_private.audit(actor,action,registration_id) VALUES(u,'contest-magic-'||op,r.id);
  IF op='revoke' THEN RETURN jsonb_build_object('ok',true); END IF;
  tok:=hajji_ticket_private.random_token();
  INSERT INTO hajji_ticket_private.contest_admin_magic_links(token_hash,registration_id,issued_by) VALUES(hajji_ticket_private.hash(tok),r.id,u);
  SELECT contest_group_url INTO grp FROM hajji_ticket_private.referral_settings WHERE id;
  RETURN jsonb_build_object('ok',true,'href','https://autojualan.biz.id/akses-member.html?access=contest#token='||tok,
    'group_url',CASE WHEN grp ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$' THEN grp ELSE NULL END);
 END $fn$;
CREATE OR REPLACE FUNCTION public.autojualan_contest_magic_admin(op text,data jsonb)
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.contest_magic_admin(op,data) $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_magic_admin(text,jsonb),public.autojualan_contest_magic_admin(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hajji_ticket_private.contest_magic_admin(text,jsonb),public.autojualan_contest_magic_admin(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION hajji_ticket_private.gateway(k text, op text, secret text, ip text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg hajji_ticket_private.settings; r hajji_ticket_private.registrations; t text; newsecret text; result jsonb; n integer; rid text; coupon jsonb; mail text; phone_norm text; method text; banks jsonb; destination jsonb; selected_bank text; found_candidate boolean; lookup_state text; am hajji_ticket_private.affiliate_members; alias_code text; progress_row hajji_ticket_private.member_journey_progress; free_contest boolean:=false; contest_code text; contest_inviter text; contest_added boolean; contest_session boolean:=false; magic_required boolean:=false; 
begin
 select * into cfg from hajji_ticket_private.settings where id;
 banks=hajji_ticket_private.bank_options(cfg);
 if cfg.gateway_hash='' or k is null or length(k)<>64 or hajji_ticket_private.hash(k)<>cfg.gateway_hash then raise exception 'Layanan tidak tersedia.' using errcode='42501'; end if;
 cfg.ticket_price:=(hajji_ticket_private.price_schedule_state(cfg.ticket_price)->>'price')::integer;
 if op not in ('get','create','report','magic-link','redeem','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read','affiliate-follow-up','affiliate-network','lookup','resume','progress-get','progress-save','support-group','contest-enroll','contest-redeem') then raise exception 'Permintaan tidak valid.'; end if;
 if op not in ('get','progress-get','progress-save','support-group') then
  insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash(coalesce(ip,'unknown')))
  on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
  if n>60 then return jsonb_build_object('error','Terlalu banyak permintaan. Coba lagi nanti.'); end if;
 end if;
 -- Admin-issued contest links are distinct from paid links; only these tokens redeem here.
 IF op='contest-redeem' THEN
  IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR coalesce(data->>'token','') !~ '^[a-f0-9]{64}$' THEN
   RETURN jsonb_build_object('status','denied');
  END IF;
  SELECT rr.* INTO r FROM hajji_ticket_private.registrations rr JOIN hajji_ticket_private.contest_admin_magic_links l ON l.registration_id=rr.id
   WHERE l.token_hash=hajji_ticket_private.hash(data->>'token') AND NOT l.revoked AND hajji_ticket_private.contest_free_access(rr.id) AND EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=rr.id AND m.active AND m.approved_at IS NOT NULL);
  IF r.id IS NULL THEN RETURN jsonb_build_object('status','denied'); END IF;
  -- Registration lock serializes issuance/revocation and redemption.
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=r.id FOR UPDATE;
  IF NOT hajji_ticket_private.contest_free_access(r.id) OR NOT EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=r.id AND m.active AND m.approved_at IS NOT NULL) OR NOT EXISTS(
   SELECT 1 FROM hajji_ticket_private.contest_admin_magic_links l WHERE l.registration_id=r.id AND l.token_hash=hajji_ticket_private.hash(data->>'token') AND NOT l.revoked)
   THEN RETURN jsonb_build_object('status','denied'); END IF;
  newsecret=hajji_ticket_private.random_token();
  INSERT INTO hajji_ticket_private.contest_admin_magic_sessions(secret_hash,link_hash)
   VALUES(hajji_ticket_private.hash(newsecret),hajji_ticket_private.hash(data->>'token'));
  RETURN hajji_ticket_private.contest_magic_role(r)||jsonb_build_object('ok',true,'next','/affiliasi','secret',newsecret);
 END IF;
 if secret~'^[a-f0-9]{64}$' then
  SELECT rr.* INTO r FROM hajji_ticket_private.registrations rr
   JOIN hajji_ticket_private.contest_admin_magic_links l ON l.registration_id=rr.id
   JOIN hajji_ticket_private.contest_admin_magic_sessions s ON s.link_hash=l.token_hash
   WHERE s.secret_hash=hajji_ticket_private.hash(secret) AND s.expires_at>now() AND NOT l.revoked AND hajji_ticket_private.contest_free_access(rr.id) AND EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m WHERE m.registration_id=rr.id AND m.active AND m.approved_at IS NOT NULL);
  contest_session:=r.id IS NOT NULL;
  if not contest_session then select * into r from hajji_ticket_private.registrations where secret_hash=hajji_ticket_private.hash(secret); end if;
  if r.id is null then select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.links l on l.registration_id=rr.id join hajji_ticket_private.sessions s on s.link_hash=l.token_hash where s.secret_hash=hajji_ticket_private.hash(secret) and not l.revoked and rr.status='approved' and not rr.access_suspended; end if;
 end if;
 -- Contest bearer sessions can never access paid operations, even after upgrade.
 IF contest_session THEN
  IF op='get' THEN RETURN hajji_ticket_private.contest_magic_role(r); END IF;
  IF op NOT IN ('coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read') THEN
   RAISE EXCEPTION 'Menu ini khusus member berbayar.' USING errcode='42501';
  END IF;
 END IF;
 magic_required:=r.id IS NOT NULL AND EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required mr WHERE mr.registration_id=r.id);
 -- New enrollments require admin delivery. Legacy cookie sessions stay intact
 -- until an admin explicitly issues/revokes a link for that registration.
 IF magic_required AND NOT contest_session AND hajji_ticket_private.contest_free_access(r.id) THEN
  IF r.program='affiliate_only' THEN
   IF op='get' THEN RETURN jsonb_build_object('registration',null); END IF;
   RAISE EXCEPTION 'Akses affiliate tidak aktif.' USING errcode='42501';
  END IF;
  IF op IN ('affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read') THEN
   RAISE EXCEPTION 'Akses affiliate tidak aktif.' USING errcode='42501';
  END IF;
 END IF;

 -- Contest is independent of the paid invoice.
 IF op='contest-enroll' THEN
  IF r.id IS NULL OR r.access_suspended OR NOT ((r.program IN ('hajj','umrah') AND r.status IN ('pending','reported','approved')) OR (r.program='affiliate_only' AND r.status='affiliate_only')) THEN RETURN jsonb_build_object('status','denied'); END IF;
  IF jsonb_typeof(data) IS DISTINCT FROM 'object' OR lower(trim(coalesce(data->>'email',''))) IS DISTINCT FROM lower(trim(r.email)) OR hajji_ticket_private.normalize_phone(coalesce(data->>'phone','')) IS DISTINCT FROM hajji_ticket_private.normalize_phone(r.phone) THEN RETURN jsonb_build_object('status','denied'); END IF;
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=r.id FOR UPDATE;
  IF r.access_suspended OR NOT ((r.program IN ('hajj','umrah') AND r.status IN ('pending','reported','approved')) OR (r.program='affiliate_only' AND r.status='affiliate_only')) THEN RETURN jsonb_build_object('status','denied'); END IF;
  IF lower(trim(coalesce(data->>'email',''))) IS DISTINCT FROM lower(trim(r.email)) OR hajji_ticket_private.normalize_phone(coalesce(data->>'phone','')) IS DISTINCT FROM hajji_ticket_private.normalize_phone(r.phone) THEN RETURN jsonb_build_object('status','denied'); END IF;
  INSERT INTO hajji_ticket_private.contest_enrollments(registration_id) VALUES(r.id) ON CONFLICT DO NOTHING;
  contest_added:=FOUND;
  INSERT INTO hajji_ticket_private.affiliate_members(registration_id,requested_at,approved_at,active) VALUES(r.id,now(),now(),true) ON CONFLICT(registration_id) DO NOTHING;
  IF contest_added THEN
   contest_code:=upper(trim(coalesce(data->>'referral_code','')));
   IF contest_code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$' AND contest_code<>'50JUTA' THEN
    contest_inviter:=hajji_ticket_private.affiliate_owner(contest_code);
    IF contest_inviter IS NOT NULL AND contest_inviter<>r.id AND EXISTS(SELECT 1 FROM hajji_ticket_private.referral_settings WHERE id AND enabled) THEN
     INSERT INTO hajji_ticket_private.contest_invitation_attributions(registration_id,inviter_id,referral_code) VALUES(r.id,contest_inviter,contest_code) ON CONFLICT DO NOTHING;
    END IF;
   END IF;
  END IF;
  RETURN jsonb_build_object('status','registered','next',CASE WHEN r.status='approved' AND r.program IN ('hajj','umrah') THEN '/member-area' ELSE '/affiliasi' END);
 END IF;
 free_contest:=coalesce(hajji_ticket_private.contest_free_access(r.id),false);
 IF free_contest AND r.program IN ('hajj','umrah') AND op NOT IN ('get','create','report','coupon','lookup','resume','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read') THEN
  RAISE EXCEPTION 'Menu ini khusus member berbayar.' USING errcode='42501';
 END IF;
 IF free_contest AND op IN ('affiliate-withdraw','affiliate-bank-save','affiliate-proof') THEN
  SELECT * INTO am FROM hajji_ticket_private.affiliate_members WHERE registration_id=r.id FOR UPDATE;
  IF am.contest_identity_verified_at IS NULL OR am.contest_identity_verified_by IS NULL THEN RAISE EXCEPTION 'Verifikasi identitas pencairan oleh admin diperlukan.' USING errcode='42501'; END IF;
 END IF;

 -- Free entry is a verified non-purchase identity. No paid side effects.
 if r.program='affiliate_only' then
  if r.status is distinct from 'affiliate_only' or r.access_suspended then
   if op='get' then return jsonb_build_object('registration',null);end if;
   raise exception 'Akses affiliate tidak aktif.' using errcode='42501';
  end if;
  if op not in ('get','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-proof','affiliate-notification-read') then
   raise exception 'Menu ini khusus member berbayar.' using errcode='42501';
  end if;
  -- Unverified contact details never authorize changing bank details or taking money.
  if op in ('affiliate-withdraw','affiliate-bank-save','affiliate-proof') then
   select * into am from hajji_ticket_private.affiliate_members where registration_id=r.id for update;
   if am.contest_identity_verified_at is null or am.contest_identity_verified_by is null then
    raise exception 'Verifikasi identitas pencairan oleh admin diperlukan.' using errcode='42501';
   end if;
  end if;
  if op='get' then
   return jsonb_build_object('registration',jsonb_build_object('id',r.id,'name',r.name,'program',r.program,'avatar',r.avatar,'status',r.status,'access_suspended',false),'memberAreaAccess','affiliate_only');
  end if;
 end if;
 if op='affiliate-network' then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended then raise exception 'Akses member aktif diperlukan.' using errcode='42501';end if;
  if data ? 'offset' and coalesce(data->>'offset','') !~ '^[0-9]{1,6}$' then raise exception 'Halaman jaringan tidak valid.';end if;
  -- The root is the verified session only. Any client-supplied root/member ID is ignored.
  return jsonb_build_object('network',hajji_ticket_private.affiliate_network(r.id,coalesce((data->>'offset')::integer,0)));
 end if;
 if op='affiliate-proof' then
  if r.id is null or (r.status not in ('approved','affiliate_only') and not free_contest) or r.access_suspended then raise exception 'Tiket aktif diperlukan.' using errcode='42501';end if;
  select jsonb_build_object('proof',encode(p.image_bytes,'base64')) into result from hajji_ticket_private.affiliate_payout_proofs p join hajji_ticket_private.affiliate_withdrawals w on w.id=p.withdrawal_id where w.registration_id=r.id and w.status='paid' and w.id=(data->>'id')::uuid;
  if result is null then raise exception 'Bukti transfer tidak tersedia.';end if;
  return result;
 end if;
 if op='support-group' then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended then raise exception 'Akses member aktif diperlukan.' using errcode='42501';end if;
  return jsonb_build_object('url',cfg.whatsapp_group_url);
 end if;
 -- A browser may be shared by a previous registrant. Never treat its cookie as a match for unrelated identity.
 if op='create' and r.id is not null and not hajji_ticket_private.identity_typo_match(r.name,r.email,r.phone,data->>'name',data->>'email',data->>'phone') then
  r=null;
 end if;
 if op='lookup' then
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or length(coalesce(data->>'email',''))>150 or coalesce(data->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or coalesce(data->>'phone','') !~ '^(\+?62|0)8[0-9]{7,12}$' then raise exception 'Periksa kembali nama, email, dan nomor WA.';end if;
  mail=lower(trim(data->>'email'));phone_norm=hajji_ticket_private.normalize_phone(data->>'phone');
  if r.id is not null and hajji_ticket_private.identity_typo_match(r.name,r.email,r.phone,data->>'name',mail,phone_norm) then
   lookup_state=case when r.access_suspended then 'suspended' else 'verified' end;
   if r.access_suspended then r=null;end if;
  else
   -- Recovery tolerates a minor typo in ONE field only; other two must match.
   -- Count all possible matches, including unpaid and suspended records.
   insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash('lookup-recovery:'||coalesce(ip,'unknown')))
   on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
   if n>10 then return jsonb_build_object('error','Terlalu banyak percobaan. Coba kembali dalam 30 menit.');end if;
   found_candidate=hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone');
   r=null;
   select count(*),min(rr.id) into n,rid from hajji_ticket_private.registrations rr
   where hajji_ticket_private.identity_typo_match(rr.name,rr.email,rr.phone,data->>'name',mail,phone_norm);
   if n=1 then
    select * into r from hajji_ticket_private.registrations where id=rid for update;
    if hajji_ticket_private.identity_typo_match(r.name,r.email,r.phone,data->>'name',mail,phone_norm) then
     if r.access_suspended then
      r=null;lookup_state='suspended';
     elsif hajji_ticket_private.contest_free_access(r.id) then
      -- Contacts alone do not recover a contest account or mint a new bearer.
      r=null;lookup_state='review';
     elsif r.status='approved' then
      t=hajji_ticket_private.issue_link(r.id);
      newsecret=hajji_ticket_private.random_token();
      insert into hajji_ticket_private.sessions(secret_hash,link_hash) values(hajji_ticket_private.hash(newsecret),hajji_ticket_private.hash(split_part(t,'#token=',2)));
      lookup_state='verified';
     elsif r.status in ('pending','reported') then
      -- Recover the existing invoice, not a second registration. Never mark a ticket paid here.
      newsecret=hajji_ticket_private.random_token();
      update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(newsecret) where id=r.id returning * into r;
      lookup_state='verified';
     else
      r=null;lookup_state='review';
     end if;
    else
     r=null;lookup_state='review';
    end if;
   else
    lookup_state=case when found_candidate or n>0 then 'review' else 'new' end;
   end if;
  end if;
 elsif op in ('progress-get','progress-save') then
  if r.id is null or r.status is distinct from 'approved' or r.access_suspended or data->>'member_id' is distinct from r.id then raise exception 'Tiket aktif diperlukan.';end if;
  if op='progress-save' then
   -- Sync rate is per verified registration; shared Wi-Fi does not consume another member's quota.
   insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash('member-progress:'||r.id))
   on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
   if n>100 then return jsonb_build_object('error','Sinkronisasi terlalu sering. Progres lokal tetap tersimpan; coba lagi nanti.');end if;
   if jsonb_typeof(data->'snapshot') is distinct from 'object' or octet_length((data->'snapshot')::text)>32000 or coalesce(data->>'rank','') !~ '^[0-9]{1,3}$' or (data->>'rank')::integer not between 0 and 168 then raise exception 'Checkpoint tidak valid.';end if;
   if exists(select 1 from jsonb_each(data->'snapshot') e where length(e.key)>150 or e.key !~ '^(manasik-(hajj-|miqat-room-|arrival-walk-|continuous-|sai-approach-|tahallul-approach-|tawaf-quest-|sai-quest-|tahallul-quest-|aqabah-activities-|arafah-activities-|muzdalifah-activities-|mina-camp-|mina-activity-|arafah-activity-|city-stars-|travel-story-|player-appearance-)|umroh-digital-(preview-|checkpoint-))' or jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>6000) then raise exception 'Data checkpoint tidak valid.';end if;
   insert into hajji_ticket_private.member_journey_progress(registration_id,program,rank,snapshot) values(r.id,r.program,(data->>'rank')::integer,hajji_ticket_private.merge_member_progress('{}'::jsonb,data->'snapshot',true))
   on conflict(registration_id,program) do update set rank=greatest(member_journey_progress.rank,excluded.rank),snapshot=hajji_ticket_private.merge_member_progress(member_journey_progress.snapshot,excluded.snapshot,excluded.rank>member_journey_progress.rank),updated_at=now();
  end if;
  select * into progress_row from hajji_ticket_private.member_journey_progress where registration_id=r.id and program=r.program;
  return jsonb_build_object('progress',case when progress_row.registration_id is null then null else jsonb_build_object('rank',progress_row.rank,'snapshot',progress_row.snapshot) end);
 elsif op='coupon' then
  coupon=case when data ? 'reward_ref' then hajji_ticket_private.landing_reward_coupon(data->>'reward_ref') else hajji_ticket_private.quote_coupon(data->>'code') end;
  return jsonb_build_object('coupon',coupon,'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',null);
 elsif op='affiliate-follow-up' then
  return hajji_ticket_private.affiliate_follow_up(r.id,data->>'buyer_id');
 elsif op in ('affiliate','affiliate-request','affiliate-save','affiliate-withdraw','affiliate-bank-save','affiliate-notification-read') then
  if r.id is null or (r.status not in ('approved','affiliate_only') and not free_contest) or r.access_suspended then raise exception 'Tiket aktif diperlukan.' using errcode='42501';end if;
  if op='affiliate-request' then insert into hajji_ticket_private.affiliate_members(registration_id) values(r.id) on conflict do nothing;end if;
  select * into am from hajji_ticket_private.affiliate_members where registration_id=r.id for update;
  if op='affiliate-notification-read' then
  if coalesce(data->>'through_id','') !~ '^[0-9]{1,18}$' then raise exception 'Notifikasi tidak valid.';end if;
  update hajji_ticket_private.affiliate_payout_events set member_read_at=now() where registration_id=r.id and id<=(data->>'through_id')::bigint and member_read_at is null;
 end if;
 if op='affiliate-bank-save' then
   if am.approved_at is null then raise exception 'Affiliate terverifikasi diperlukan.';end if;
   if length(trim(coalesce(data->>'bank',''))) not between 2 and 40 or length(trim(coalesce(data->>'holder',''))) not between 2 and 80 or trim(coalesce(data->>'account','')) !~ '^[0-9]{5,30}$' then raise exception 'Lengkapi rekening tujuan.';end if;
   insert into hajji_ticket_private.affiliate_bank_profiles(registration_id,bank,holder,account) values(r.id,trim(data->>'bank'),trim(data->>'holder'),trim(data->>'account'))
   on conflict(registration_id) do update set bank=excluded.bank,holder=excluded.holder,account=excluded.account,updated_at=now();
  end if;
  if op='affiliate-withdraw' then
   if data->'use_saved_bank'='true'::jsonb then
    select data||jsonb_build_object('bank',bp.bank,'holder',bp.holder,'account',bp.account) into destination from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and to_jsonb(bp.updated_at)=data->'bank_version';
    if destination is null then raise exception 'Rekening belum tersimpan atau telah berubah. Muat ulang saldo dan periksa kembali.';end if;
    data:=destination;
   end if;
   perform hajji_ticket_private.request_affiliate_withdrawal(r.id,data);
  end if;
  if op='affiliate-save' then
   if free_contest and not exists(select 1 from hajji_ticket_private.referral_settings where id and enabled and free_commission_percent is not null) then raise exception 'Program Affiliate Kontes belum dibuka.';end if;
   if am.approved_at is null or not am.active then raise exception 'Affiliate belum aktif.';end if;
   alias_code=upper(trim(coalesce(data->>'code','')));
   if alias_code !~ '^[A-Z0-9][A-Z0-9-]{2,29}$' or alias_code ~ '^HJ-' or lower(alias_code) in ('50juta','kontes','daftar-affiliate','member-area','uji-kota','bankkonten','index','checkout','affiliate','account','admin','studio','peserta','certificate-admin','voice-admin','verify','offline','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure','character-preview','api','assets','public') then raise exception 'Kode tidak valid atau dicadangkan.';end if;
   perform pg_catalog.pg_advisory_xact_lock(940622);
   if exists(select 1 from hajji_ticket_private.promo_coupons where code=alias_code) then raise exception 'Kode sudah digunakan.';end if;
   insert into hajji_ticket_private.affiliate_aliases(code,registration_id) values(alias_code,r.id) on conflict do nothing;
   if not exists(select 1 from hajji_ticket_private.affiliate_aliases where code=alias_code and registration_id=r.id) then raise exception 'Kode sudah digunakan affiliate lain.';end if;
   if data->>'kind'='coupon' then
    if not exists(select 1 from hajji_ticket_private.promo_coupons p where p.code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code,''))) and p.enabled) then raise exception 'Pilih kupon induk aktif.';end if;
    update hajji_ticket_private.affiliate_members set coupon_code=alias_code,parent_coupon_code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code))) where registration_id=r.id returning * into am; else update hajji_ticket_private.affiliate_members set code=alias_code where registration_id=r.id returning * into am;end if;
  end if;
  return jsonb_build_object('affiliate',jsonb_build_object('wallet',hajji_ticket_private.affiliate_wallet(r.id),'payout_inbox',hajji_ticket_private.payout_inbox(r.id,false),'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null and (not free_contest or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null))),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null and (not free_contest or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null)),'contest_identity_verified',case when free_contest then (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null) else null end,'withdrawals',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'reference',w.reference,'note',w.note,'has_proof',exists(select 1 from hajji_ticket_private.affiliate_payout_proofs p where p.withdrawal_id=w.id)) order by w.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals w where w.registration_id=r.id),'code',coalesce(am.code,r.id),'coupon_code',coalesce(am.coupon_code,am.code,r.id),'member_id',r.id,'member_name',r.name,'buyers',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created desc),'[]'::jsonb) from (select x.id,left(x.name,60) as name,x.program,x.status,x.amount,x.created,case when x.status='approved' then x.referral_commission else 0 end as commission from hajji_ticket_private.registrations x where x.referrer_id=r.id order by x.created desc limit 100)b),'requested',am.registration_id is not null,'eligible',coalesce(am.active and am.approved_at is not null,false) and (not free_contest or exists(select 1 from hajji_ticket_private.referral_settings where id and enabled and free_commission_percent is not null)),'parent_coupon_code',am.parent_coupon_code,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'discount',case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p where p.enabled),'discount',coalesce((select case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end from hajji_ticket_private.promo_coupons p where p.code=am.parent_coupon_code and p.enabled),0),'enabled',(select enabled and (not free_contest or free_commission_percent is not null) from hajji_ticket_private.referral_settings where id),'commission_percent',(select case when free_contest then free_commission_percent else commission_percent end from hajji_ticket_private.referral_settings where id),'contest_enabled',coalesce(am.active and am.approved_at is not null,false) and hajji_ticket_private.affiliate_referral_eligible(r.id) and coalesce((select enabled from hajji_ticket_private.referral_settings where id),false),'contest_code',case when am.code~'^[A-Z0-9][A-Z0-9-]{2,29}$' and am.code<>'50JUTA' and exists(select 1 from hajji_ticket_private.affiliate_aliases a where a.code=am.code and a.registration_id=r.id) then am.code else r.id end,'contest_invited',(select count(*) from hajji_ticket_private.contest_invitation_attributions where inviter_id=r.id),'referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved'),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')),'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',hajji_ticket_private.public_row(r),'memberAreaAccess',case when free_contest then 'affiliate_only' else 'paid' end);
 elsif op='create' and r.id is null then
  if not cfg.enabled and not exists(select 1 from hajji_ticket_private.qris_config where id and enabled) then raise exception 'Pendaftaran belum dibuka.'; end if;
  if length(trim(coalesce(data->>'name',''))) not between 2 and 60 or coalesce(data->>'phone','') !~ '^(\+?62|0)8[0-9]{7,12}$' or coalesce(data->>'program','') not in ('hajj','umrah') or coalesce(data->>'avatar','') not in ('male','female') or data->'consent' is distinct from 'true'::jsonb then raise exception 'Lengkapi data pendaftaran.'; end if;
  mail=lower(trim(coalesce(data->>'email','')));phone_norm=regexp_replace(regexp_replace(data->>'phone','^\+',''),'^0','62');
  if length(mail)>150 or mail !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Email belum valid.';end if;
  perform pg_catalog.pg_advisory_xact_lock(940621);
  if hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone') then raise exception 'Ada kemungkinan data sudah terdaftar. Cek ulang nama, email, dan nomor WA sebelum membayar lagi.';end if;
  method=coalesce(data->>'method','');
  if method not in ('qris','transfer') or (method='transfer' and not cfg.enabled) or (method='qris' and not exists(select 1 from hajji_ticket_private.qris_config where id and enabled)) then raise exception 'Pilih metode pembayaran yang tersedia.';end if;
  if method='transfer' then
   selected_bank=coalesce(nullif(data->>'bank_id',''),'primary');
   select value into destination from jsonb_array_elements(banks) where value->>'id'=selected_bank;
   if destination is null then raise exception 'Rekening tidak tersedia. Pilih kembali metode pembayaran.';end if;
  end if;
  coupon=hajji_ticket_private.quote_coupon(data->>'coupon');
  if data ? 'expected_amount' and (data->>'expected_amount')::integer is distinct from (coupon->>'amount')::integer then raise exception 'Harga berubah. Pakai ulang kode kupon sebelum membayar.';end if;
  if coalesce(coupon->>'code','')<>'' and exists(select 1 from hajji_ticket_private.registrations where id=coupon->>'referrer_id' and (lower(email)=mail or regexp_replace(regexp_replace(phone,'^\+',''),'^0','62')=phone_norm)) then raise exception 'Kupon sendiri tidak dapat digunakan.';end if;
  rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));newsecret=hajji_ticket_private.random_token();
  insert into hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,payment_method,amount,discount,referrer_id,referral_commission,transfer_destination,coupon_code) values(rid,hajji_ticket_private.hash(newsecret),trim(data->>'name'),data->>'phone',mail,data->>'program',data->>'avatar',method,(coupon->>'amount')::integer,(coupon->>'discount')::integer,coupon->>'referrer_id',(coupon->>'commission')::integer,destination,nullif(coupon->>'code','')) returning * into r;
 elsif op='report' then
  if r.id is null or r.payment_method='qris' or length(trim(coalesce(data->>'reference',''))) not between 4 and 120 then raise exception 'Isi referensi transfer yang valid.'; end if;
  update hajji_ticket_private.registrations set status='reported',reference=trim(data->>'reference'),claimed=now() where id=r.id and status in ('pending','reported') returning * into r;
  if r.id is null then raise exception 'Tiket sudah aktif. Muat ulang.'; end if;
 elsif op='magic-link' then
  select * into r from hajji_ticket_private.registrations where id=r.id for update;
  if r.id is null or r.access_suspended or r.status<>'approved' or not (r.secret_hash=hajji_ticket_private.hash(secret) or exists(select 1 from hajji_ticket_private.sessions s join hajji_ticket_private.links l on l.token_hash=s.link_hash where s.secret_hash=hajji_ticket_private.hash(secret) and l.registration_id=r.id and not l.revoked)) then raise exception 'Akses telah berubah. Gunakan Magic Link terbaru.';end if;
  t=hajji_ticket_private.issue_link(r.id);
 elsif op='resume' then
  if coalesce(data->>'token','') !~ '^[a-f0-9]{64}$' then raise exception 'Tautan pemulihan tidak valid.';end if;
  select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.resume_tokens l on l.registration_id=rr.id where l.token_hash=hajji_ticket_private.hash(data->>'token') and not l.used and l.expires_at>clock_timestamp() and rr.status in ('pending','reported') and not rr.access_suspended;
  if r.id is null then raise exception 'Tautan pemulihan tidak aktif. Minta tautan terbaru kepada admin.';end if;
  select * into r from hajji_ticket_private.registrations where id=r.id for update;
  if r.id is null or r.status not in ('pending','reported') or r.access_suspended then raise exception 'Status tiket berubah. Hubungi admin.';end if;
  update hajji_ticket_private.resume_tokens set used=true where token_hash=hajji_ticket_private.hash(data->>'token') and registration_id=r.id and not used and expires_at>clock_timestamp();
  if not found then raise exception 'Tautan pemulihan sudah digunakan atau kedaluwarsa.';end if;
  newsecret=hajji_ticket_private.random_token();
  update hajji_ticket_private.registrations set secret_hash=hajji_ticket_private.hash(newsecret) where id=r.id returning * into r;
 elsif op='redeem' then
  if coalesce(data->>'token','') !~ '^[a-f0-9]{64}$' then raise exception 'Magic link tidak valid.'; end if;
  select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.links l on l.registration_id=rr.id where l.token_hash=hajji_ticket_private.hash(data->>'token') and not l.revoked and rr.status='approved' and not rr.access_suspended;
  if r.id is null then raise exception 'Magic link tidak aktif.'; end if;
  select * into r from hajji_ticket_private.registrations where id=r.id for update;
  if r.status<>'approved' or r.access_suspended or not exists(select 1 from hajji_ticket_private.links where token_hash=hajji_ticket_private.hash(data->>'token') and registration_id=r.id and not revoked) then raise exception 'Magic link tidak aktif.';end if;
  newsecret=hajji_ticket_private.random_token();
  insert into hajji_ticket_private.sessions(secret_hash,link_hash) values(hajji_ticket_private.hash(newsecret),hajji_ticket_private.hash(data->>'token'));
 end if;
 result=jsonb_build_object('ticket',jsonb_build_object('amount',cfg.ticket_price,'bank',coalesce(r.transfer_destination->>'bank',cfg.bank),'account',coalesce(r.transfer_destination->>'account',cfg.account),'holder',coalesce(r.transfer_destination->>'holder',cfg.holder),'bank_options',banks,'manual_enabled',cfg.enabled or r.transfer_destination is not null,'qris_enabled',(select enabled from hajji_ticket_private.qris_config where id),'qris_test',(select test_mode from hajji_ticket_private.qris_config where id),'enabled',cfg.enabled or (select enabled from hajji_ticket_private.qris_config where id)),'registration',hajji_ticket_private.public_row(r));
 if r.status='approved' and not r.access_suspended and r.program in ('hajj','umrah') then result=result||jsonb_build_object('memberAreaAccess','paid'); elsif hajji_ticket_private.contest_free_access(r.id) AND (NOT magic_required OR contest_session) AND NOT EXISTS(SELECT 1 FROM hajji_ticket_private.contest_admin_magic_required mr WHERE mr.registration_id=r.id AND NOT contest_session) then result=result||jsonb_build_object('memberAreaAccess','affiliate_only','contestRegistration',jsonb_build_object('status','registered','product','contest_50juta')); end if;
 if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;
 if t is not null then result=result||jsonb_build_object('href',t); end if;
 if newsecret is not null then result=result||jsonb_build_object('secret',newsecret); end if;
 return result;
end $function$
;
