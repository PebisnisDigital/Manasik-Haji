-- Admin-only manual commission payout; bank submission is not a payout request.
-- Keep member ownership checks, active membership, money ledger, stored destination version,
-- existing withdrawal history and administrator confirmation unchanged.
DO $migration$
DECLARE g text; a text; t text; oldpart text; newpart text;
BEGIN
 g:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
 a:=pg_get_functiondef('hajji_ticket_private.referral_admin(text,jsonb)'::regprocedure);
 t:=pg_get_functiondef('hajji_ticket_private.require_contest_payout_identity()'::regprocedure);
 IF strpos(g,'Pencairan komisi hanya dilakukan admin.')>0 THEN RAISE EXCEPTION 'Migration already applied'; END IF;

 oldpart:=$old$   -- An unverified free affiliate may submit a draft, never replace an established payout destination.
   if (free_contest or r.program='affiliate_only') and (am.contest_identity_verified_at is null or am.contest_identity_verified_by is null) then
    insert into hajji_ticket_private.affiliate_bank_profiles(registration_id,bank,holder,account,pending_identity) values(r.id,trim(data->>'bank'),trim(data->>'holder'),trim(data->>'account'),true)
    on conflict(registration_id) do update set bank=excluded.bank,holder=excluded.holder,account=excluded.account,updated_at=now(),pending_identity=true where affiliate_bank_profiles.pending_identity;
    if not found then raise exception 'Verifikasi identitas sebelum mengubah rekening yang sudah terverifikasi.' using errcode='42501';end if;
   else
    insert into hajji_ticket_private.affiliate_bank_profiles(registration_id,bank,holder,account,pending_identity) values(r.id,trim(data->>'bank'),trim(data->>'holder'),trim(data->>'account'),false)
    on conflict(registration_id) do update set bank=excluded.bank,holder=excluded.holder,account=excluded.account,updated_at=now(),pending_identity=false;
   end if;$old$;
 newpart:=$new$   -- An active authenticated affiliate owns this bank profile; saving never initiates a transfer.
   insert into hajji_ticket_private.affiliate_bank_profiles(registration_id,bank,holder,account,pending_identity)
   values(r.id,trim(data->>'bank'),trim(data->>'holder'),trim(data->>'account'),(free_contest or r.program='affiliate_only') and (am.contest_identity_verified_at is null or am.contest_identity_verified_by is null))
   on conflict(registration_id) do update set bank=excluded.bank,holder=excluded.holder,account=excluded.account,updated_at=now(),pending_identity=excluded.pending_identity;$new$;
 IF strpos(g,oldpart)=0 THEN RAISE EXCEPTION 'Bank save branch changed'; END IF;
 g:=replace(g,oldpart,newpart);

 oldpart:=$old$  if op='affiliate-withdraw' then
   if data->'use_saved_bank'='true'::jsonb then
    select data||jsonb_build_object('bank',bp.bank,'holder',bp.holder,'account',bp.account) into destination from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and to_jsonb(bp.updated_at)=data->'bank_version';
    if destination is null then raise exception 'Rekening belum tersimpan atau telah berubah. Muat ulang saldo dan periksa kembali.';end if;
    data:=destination;
   end if;
   perform hajji_ticket_private.request_affiliate_withdrawal(r.id,data);
  end if;$old$;
 IF strpos(g,oldpart)=0 THEN RAISE EXCEPTION 'Withdrawal branch changed'; END IF;
 g:=replace(g,oldpart,$new$  if op='affiliate-withdraw' then
   raise exception 'Pencairan komisi hanya dilakukan admin.' using errcode='42501';
  end if;$new$);

 oldpart:=$old$'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null and (not free_contest or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null))),'bank_profile_saved',exists(select 1 from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and (bp.pending_identity or not (free_contest or r.program='affiliate_only') or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null))),'can_save_bank',am.approved_at is not null and coalesce(am.active,false) and (not (free_contest or r.program='affiliate_only') or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null) or not exists(select 1 from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and not bp.pending_identity)),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null and (not free_contest or (am.contest_identity_verified_at is not null and am.contest_identity_verified_by is not null)),$old$;
 newpart:=$new$'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'masked_account','•••• ' || right(bp.account,4),'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id and am.approved_at is not null),'bank_profile_saved',exists(select 1 from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=r.id),'can_save_bank',am.approved_at is not null and coalesce(am.active,false),'payout_enabled',false,'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',false,$new$;
 IF strpos(g,oldpart)=0 THEN RAISE EXCEPTION 'Bank response branch changed'; END IF;
 g:=replace(g,oldpart,newpart);

 -- Only the two admin-only stored destination checks change; do not weaken other membership checks.
 oldpart:=$old$(hajji_ticket_private.contest_free_access(r.id) and m.contest_identity_verified_at is not null and m.contest_identity_verified_by is not null)$old$;
 IF (length(a)-length(replace(a,oldpart,'')))/length(oldpart)<>2 THEN RAISE EXCEPTION 'Admin payout gates changed'; END IF;
 a:=replace(a,oldpart,'hajji_ticket_private.contest_free_access(r.id)');
 -- Keep the guard for historical member requests, and allow only the superadmin's direct
 -- paid record (already checked against versioned bank destination, available saldo and confirmation).
 oldpart:=$old$BEGIN
 IF NEW.status IN ('pending','processing','paid') AND EXISTS ($old$;
 newpart:=$new$BEGIN
 IF TG_OP='INSERT' AND NEW.status='paid' AND NEW.admin_quick_record
    AND NEW.processed_by=auth.uid() AND EXISTS(select 1 from auth.users where id=auth.uid() and raw_app_meta_data->>'manasik_superadmin'='true')
    AND NEW.bank IS NOT NULL AND NEW.account IS NOT NULL AND NEW.holder IS NOT NULL THEN
   RETURN NEW;
 END IF;
 IF NEW.status IN ('pending','processing','paid') AND EXISTS ($new$;
 IF strpos(t,oldpart)=0 THEN RAISE EXCEPTION 'Payout guard changed'; END IF;
 t:=replace(t,oldpart,newpart);
 EXECUTE g; EXECUTE a; EXECUTE t;
END
$migration$;
