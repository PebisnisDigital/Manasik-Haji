
-- Merge saved checkpoints without replacing an account's entire journey.
create or replace function hajji_ticket_private.progress_json(raw text) returns jsonb
language plpgsql immutable set search_path='' as $$
begin return raw::jsonb; exception when others then return null; end $$;
create or replace function hajji_ticket_private.progress_stars(raw text) returns jsonb
language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(n order by n),'[]'::jsonb) from
 (select distinct (v#>>'{}')::int as n from jsonb_array_elements(
 case when jsonb_typeof(hajji_ticket_private.progress_json(raw))='array' then hajji_ticket_private.progress_json(raw) else '[]'::jsonb end) v
 where jsonb_typeof(v)='number' and (v#>>'{}') ~ '^([1-9]|1[012])$') s
$$;
create or replace function hajji_ticket_private.progress_metric(v jsonb, fields text[]) returns numeric[]
language sql immutable set search_path='' as $$
 select array_agg(case when coalesce(v->>f,'') ~ '^[0-9]{1,6}(\.[0-9]{1,8})?$' then (v->>f)::numeric when v->f='true'::jsonb then 1 else 0 end order by ord)
 from unnest(fields) with ordinality t(f,ord)
$$;
create or replace function hajji_ticket_private.merge_member_progress(old_snapshot jsonb,new_snapshot jsonb,prefer_new boolean) returns jsonb
language plpgsql immutable set search_path='' as $$
declare merged jsonb:=coalesce(old_snapshot,'{}'::jsonb); e record; prior jsonb; incoming jsonb; fields text[]; selected jsonb; core jsonb; core_key text; old_stars jsonb; new_stars jsonb; stars jsonb;
begin
 -- Preserve disjoint records; use actual progress within each record, not the aggregate rank.
 for e in select key,value from jsonb_each(coalesce(new_snapshot,'{}'::jsonb)) where key not like '%-checkpoint-%' order by key loop
  if e.key='manasik-city-stars-v1' then continue;end if;
  incoming=hajji_ticket_private.progress_json(e.value#>>'{}');prior=hajji_ticket_private.progress_json(merged->>e.key);
  if incoming is null then continue;end if;
  if prior is null then merged=jsonb_set(merged,array[e.key],e.value,true);continue;end if;
  if coalesce(prior->>'version','') ~ '^[0-9]+$' and (prior->>'version')::numeric>1 then continue;end if;
  if incoming->>'version' is distinct from '1' then continue;end if;
  fields=case
   when e.key ~ '^(manasik-hajj-[a-z-]+-v1|umroh-digital-preview-(hajj|umrah))(\.backup)?$' then array['step']
   when e.key ~ 'manasik-(tawaf|sai)-quest-' then array['stage','laps','legs','gate']
   when e.key ~ 'manasik-tahallul-quest-' then array['stage','cuts']
   when e.key ~ 'manasik-miqat-room-' then array['stage','book']
   when e.key ~ 'manasik-arrival-walk-' then array['stage','active']
   when e.key ~ 'manasik-continuous-tawaf-' then array['poi','started','active']
   when e.key ~ 'manasik-(sai|tahallul)-approach-' then array['step','active']
   when e.key ~ 'manasik-(aqabah|arafah|muzdalifah)-activities-v1:|manasik-mina-camp-v1:' then array['beat','throws','stones','cuts','elapsed']
   when e.key ~ 'manasik-(mina|arafah)-activity-v1:' then array['phase','elapsed']
   else null end;
  if fields is not null then
   if hajji_ticket_private.progress_metric(incoming,fields)>hajji_ticket_private.progress_metric(prior,fields) then merged=jsonb_set(merged,array[e.key],e.value,true);end if;
  elsif e.key='manasik-travel-story-v1' and jsonb_typeof(prior->'arrivals')='array' and jsonb_typeof(incoming->'arrivals')='array' then
   select jsonb_set(case when prefer_new then incoming else prior end,'{arrivals}',coalesce(jsonb_agg(v order by v),'[]'::jsonb),true) into selected from (select distinct v from jsonb_array_elements((prior->'arrivals')||(incoming->'arrivals')) v) s;
   merged=jsonb_set(merged,array[e.key],to_jsonb(selected::text),true);
  elsif e.key='manasik-player-appearance-v1' then
   selected=case when prefer_new then incoming else prior end;
   if prior->>'hair'='shaved' or incoming->>'hair'='shaved' then selected=jsonb_set(selected,'{hair}','"shaved"'::jsonb,true);
   elsif prior->>'hair'='trimmed' or incoming->>'hair'='trimmed' then selected=jsonb_set(selected,'{hair}','"trimmed"'::jsonb,true);end if;
   if prior->'hajjPeak'='true'::jsonb or incoming->'hajjPeak'='true'::jsonb then selected=jsonb_set(selected,'{hajjPeak}','true'::jsonb,true);end if;
   merged=jsonb_set(merged,array[e.key],to_jsonb(selected::text),true);
  elsif prefer_new then merged=jsonb_set(merged,array[e.key],e.value,true);
  end if;
 end loop;
 -- Count checkpoints must refer to the exact selected run and step.
 for e in select key,value from jsonb_each(coalesce(old_snapshot,'{}'::jsonb)||coalesce(new_snapshot,'{}'::jsonb)) where key ~ '^(manasik-hajj-[a-z-]+-checkpoint-v1|umroh-digital-checkpoint-(hajj|umrah))$' loop
  core_key=case when e.key like 'umroh-digital-%' then replace(e.key,'checkpoint','preview') else replace(e.key,'-checkpoint-v1','-v1') end;
  core=hajji_ticket_private.progress_json(merged->>core_key);
  prior=hajji_ticket_private.progress_json(old_snapshot->>e.key);incoming=hajji_ticket_private.progress_json(new_snapshot->>e.key);
  if prior->>'id' is distinct from core->>'id' or prior->>'step' is distinct from core->>'step' or core->>'id' is null then prior=null;end if;
  if incoming->>'id' is distinct from core->>'id' or incoming->>'step' is distinct from core->>'step' or core->>'id' is null then incoming=null;end if;
  selected=case when prior is null then incoming when incoming is null then prior when hajji_ticket_private.progress_metric(incoming,array['count'])>hajji_ticket_private.progress_metric(prior,array['count']) then incoming else prior end;
  if selected is not null then merged=jsonb_set(merged,array[e.key],to_jsonb(selected::text),true);end if;
 end loop;
 -- Previously awarded stars are permanent; union by exact level number, not a counter.
 old_stars=hajji_ticket_private.progress_stars(old_snapshot->>'manasik-city-stars-v1');
 new_stars=hajji_ticket_private.progress_stars(new_snapshot->>'manasik-city-stars-v1');
 select coalesce(jsonb_agg(v order by (v#>>'{}')::int),'[]'::jsonb) into stars from (select distinct v from jsonb_array_elements(old_stars||new_stars) v) s;
 if old_snapshot ? 'manasik-city-stars-v1' or new_snapshot ? 'manasik-city-stars-v1' then merged=jsonb_set(merged,'{manasik-city-stars-v1}',to_jsonb(stars::text),true);end if;
 if octet_length(merged::text)>32000 then raise exception 'Cadangan progres terlalu besar. Hubungi support; data lama tetap aman.';end if;
 return merged;
end $$;
revoke all on function hajji_ticket_private.progress_json(text),hajji_ticket_private.progress_stars(text),hajji_ticket_private.progress_metric(jsonb,text[]),hajji_ticket_private.merge_member_progress(jsonb,jsonb,boolean) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION hajji_ticket_private.gateway(k text, op text, secret text, ip text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg hajji_ticket_private.settings; r hajji_ticket_private.registrations; t text; newsecret text; result jsonb; n integer; rid text; coupon jsonb; mail text; phone_norm text; method text; banks jsonb; destination jsonb; selected_bank text; found_candidate boolean; lookup_state text; am hajji_ticket_private.affiliate_members; alias_code text; progress_row hajji_ticket_private.member_journey_progress; 
begin
 select * into cfg from hajji_ticket_private.settings where id;
 banks=hajji_ticket_private.bank_options(cfg);
 if cfg.gateway_hash='' or k is null or length(k)<>64 or hajji_ticket_private.hash(k)<>cfg.gateway_hash then raise exception 'Layanan tidak tersedia.' using errcode='42501'; end if;
 if op not in ('get','create','report','magic-link','redeem','coupon','affiliate','affiliate-request','affiliate-save','affiliate-withdraw','lookup','resume','progress-get','progress-save','support-group') then raise exception 'Permintaan tidak valid.'; end if;
 if op not in ('get','progress-get','support-group') then
  insert into hajji_ticket_private.rate(bucket) values(hajji_ticket_private.hash(coalesce(ip,'unknown')))
  on conflict(bucket) do update set hits=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then 1 else hajji_ticket_private.rate.hits+1 end, started=case when hajji_ticket_private.rate.started<now()-interval '30 minutes' then now() else hajji_ticket_private.rate.started end returning hits into n;
  if n>60 then return jsonb_build_object('error','Terlalu banyak permintaan. Coba lagi nanti.'); end if;
 end if;
 if secret~'^[a-f0-9]{64}$' then
  select * into r from hajji_ticket_private.registrations where secret_hash=hajji_ticket_private.hash(secret);
  if r.id is null then select rr.* into r from hajji_ticket_private.registrations rr join hajji_ticket_private.links l on l.registration_id=rr.id join hajji_ticket_private.sessions s on s.link_hash=l.token_hash where s.secret_hash=hajji_ticket_private.hash(secret) and not l.revoked and rr.status='approved' and not rr.access_suspended; end if;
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
   if jsonb_typeof(data->'snapshot') is distinct from 'object' or octet_length((data->'snapshot')::text)>32000 or coalesce(data->>'rank','') !~ '^[0-9]{1,3}$' or (data->>'rank')::integer not between 1 and 168 then raise exception 'Checkpoint tidak valid.';end if;
   if exists(select 1 from jsonb_each(data->'snapshot') e where length(e.key)>150 or e.key !~ '^(manasik-(hajj-|miqat-room-|arrival-walk-|continuous-|sai-approach-|tahallul-approach-|tawaf-quest-|sai-quest-|tahallul-quest-|aqabah-activities-|arafah-activities-|muzdalifah-activities-|mina-camp-|mina-activity-|arafah-activity-|city-stars-|travel-story-|player-appearance-)|umroh-digital-(preview-|checkpoint-))' or jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>6000) then raise exception 'Data checkpoint tidak valid.';end if;
   insert into hajji_ticket_private.member_journey_progress(registration_id,program,rank,snapshot) values(r.id,r.program,(data->>'rank')::integer,hajji_ticket_private.merge_member_progress('{}'::jsonb,data->'snapshot',true))
   on conflict(registration_id,program) do update set rank=greatest(member_journey_progress.rank,excluded.rank),snapshot=hajji_ticket_private.merge_member_progress(member_journey_progress.snapshot,excluded.snapshot,excluded.rank>member_journey_progress.rank),updated_at=now();
  end if;
  select * into progress_row from hajji_ticket_private.member_journey_progress where registration_id=r.id and program=r.program;
  return jsonb_build_object('progress',case when progress_row.registration_id is null then null else jsonb_build_object('rank',progress_row.rank,'snapshot',progress_row.snapshot) end);
 elsif op='coupon' then
  coupon=case when data ? 'reward_ref' then hajji_ticket_private.landing_reward_coupon(data->>'reward_ref') else hajji_ticket_private.quote_coupon(data->>'code') end;
  return jsonb_build_object('coupon',coupon,'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',null);
 elsif op in ('affiliate','affiliate-request','affiliate-save','affiliate-withdraw') then
  if r.status is distinct from 'approved' or r.access_suspended then raise exception 'Tiket aktif diperlukan.';end if;
  if op='affiliate-request' then insert into hajji_ticket_private.affiliate_members(registration_id) values(r.id) on conflict do nothing;end if;
  select * into am from hajji_ticket_private.affiliate_members where registration_id=r.id for update;
  if op='affiliate-withdraw' then perform hajji_ticket_private.request_affiliate_withdrawal(r.id,data);end if;
  if op='affiliate-save' then
   if am.approved_at is null or not am.active then raise exception 'Affiliate belum aktif.';end if;
   alias_code=upper(trim(coalesce(data->>'code','')));
   if alias_code !~ '^[A-Z0-9][A-Z0-9-]{2,29}$' or alias_code ~ '^HJ-' or lower(alias_code) in ('index','checkout','affiliate','account','admin','studio','peserta','certificate-admin','voice-admin','verify','offline','district','manasik','player','sai','umrah','hajj','explore','legacy','adventure','adventure-map','avatar-preview','oleh-oleh','hajj-adventure','tawaf-adventure','sai-adventure','tahallul-adventure','mina-adventure','arafah-adventure','muzdalifah-adventure','aqabah-adventure','ifadah-adventure','tasyrik-adventure','wada-adventure','character-preview','api','assets','public') then raise exception 'Kode tidak valid atau dicadangkan.';end if;
   perform pg_catalog.pg_advisory_xact_lock(940622);
   if exists(select 1 from hajji_ticket_private.promo_coupons where code=alias_code) then raise exception 'Kode sudah digunakan.';end if;
   insert into hajji_ticket_private.affiliate_aliases(code,registration_id) values(alias_code,r.id) on conflict do nothing;
   if not exists(select 1 from hajji_ticket_private.affiliate_aliases where code=alias_code and registration_id=r.id) then raise exception 'Kode sudah digunakan affiliate lain.';end if;
   if data->>'kind'='coupon' then
    if not exists(select 1 from hajji_ticket_private.promo_coupons p where p.code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code,''))) and p.enabled) then raise exception 'Pilih kupon induk aktif.';end if;
    update hajji_ticket_private.affiliate_members set coupon_code=alias_code,parent_coupon_code=upper(trim(coalesce(data->>'parent_coupon_code',am.parent_coupon_code))) where registration_id=r.id returning * into am; else update hajji_ticket_private.affiliate_members set code=alias_code where registration_id=r.id returning * into am;end if;
  end if;
  return jsonb_build_object('affiliate',jsonb_build_object('wallet',hajji_ticket_private.affiliate_wallet(r.id),'payout_enabled',(select payout_enabled from hajji_ticket_private.referral_settings where id),'payout_minimum',(select payout_minimum from hajji_ticket_private.referral_settings where id),'can_withdraw',am.approved_at is not null,'withdrawals',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'reference',w.reference,'note',w.note) order by w.created_at desc),'[]'::jsonb) from hajji_ticket_private.affiliate_withdrawals w where w.registration_id=r.id),'code',coalesce(am.code,r.id),'coupon_code',coalesce(am.coupon_code,am.code,r.id),'member_id',r.id,'member_name',r.name,'buyers',(select coalesce(jsonb_agg(to_jsonb(b) order by b.created desc),'[]'::jsonb) from (select x.id,left(x.name,60) as name,x.program,x.status,x.amount,x.created,case when x.status='approved' then x.referral_commission else 0 end as commission from hajji_ticket_private.registrations x where x.referrer_id=r.id order by x.created desc limit 100)b),'requested',am.registration_id is not null,'eligible',coalesce(am.active and am.approved_at is not null,false),'parent_coupon_code',am.parent_coupon_code,'parent_coupons',(select coalesce(jsonb_agg(jsonb_build_object('code',p.code,'kind',p.kind,'value',p.value,'discount',case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end) order by p.code),'[]'::jsonb) from hajji_ticket_private.promo_coupons p where p.enabled),'discount',coalesce((select case when p.kind='percent' then cfg.ticket_price*p.value/100 else p.value end from hajji_ticket_private.promo_coupons p where p.code=am.parent_coupon_code and p.enabled),0),'enabled',(select enabled from hajji_ticket_private.referral_settings where id),'commission_percent',(select commission_percent from hajji_ticket_private.referral_settings where id),'referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id),'paid_referrals',(select count(*) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved'),'earned',(select coalesce(sum(referral_commission),0) from hajji_ticket_private.registrations where referrer_id=r.id and status='approved')),'ticket',jsonb_build_object('amount',cfg.ticket_price,'account',cfg.account),'registration',hajji_ticket_private.public_row(r));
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
 if lookup_state is not null then result=result||jsonb_build_object('lookup',lookup_state);end if;
 if t is not null then result=result||jsonb_build_object('href',t); end if;
 if newsecret is not null then result=result||jsonb_build_object('secret',newsecret); end if;
 return result;
end $function$
;
notify pgrst,'reload schema';
