-- Superadmin CRM: one private append-only history linked to existing records.
-- Does not change payment status, member access, pricing or affiliate attribution.
create table if not exists hajji_ticket_private.admin_contact_history (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 registration_id text references hajji_ticket_private.registrations(id) on delete cascade,
 lead_id uuid references hajji_ticket_private.kulwa_leads(id) on delete cascade,
 actor uuid not null,
 created_at timestamptz not null default now(),
 outcome text not null check(outcome in ('sent','replied','payment_issue','payment_claimed','not_interested','dont_contact')),
 note text not null default '' check(char_length(note)<=500),
 next_follow_up_on date,
 contact_basis text not null check(contact_basis in ('payment_support','inbound_or_explicit_permission')),
 check((registration_id is not null)::int+(lead_id is not null)::int=1),
 check(outcome not in ('not_interested','dont_contact','payment_claimed') or next_follow_up_on is null)
);
create index if not exists admin_contact_history_registration_idx on hajji_ticket_private.admin_contact_history(registration_id,created_at desc,id desc);
create index if not exists admin_contact_history_lead_idx on hajji_ticket_private.admin_contact_history(lead_id,created_at desc,id desc);
alter table hajji_ticket_private.admin_contact_history enable row level security;
revoke all on table hajji_ticket_private.admin_contact_history from public,anon,authenticated;

create or replace function hajji_ticket_private.admin_crm(op text, data jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
<<crm>>
declare
 uid uuid:=auth.uid(); rid text:=coalesce(data->>'id',''); kind text:=coalesce(data->>'kind','');
 today_wib date:=(now() at time zone 'Asia/Jakarta')::date;
 state text:=coalesce(data->>'status',''); query text:=left(coalesce(data->>'search',''),100);
 offs integer:=greatest(0,least(100000,coalesce((data->>'offset')::integer,0)));
 base jsonb; outcome text:=coalesce(data->>'outcome',''); notes text:=trim(coalesce(data->>'note',''));
 next_on date; req uuid; lead uuid; payment_state text; suspended boolean; linked text;
begin
 -- Consult the current server-side user's app_metadata, not a user-supplied claim.
 if uid is null or not exists(select 1 from auth.users where id=uid and raw_app_meta_data->>'manasik_superadmin'='true') then
  raise exception 'Akses superadmin diperlukan.' using errcode='42501';
 end if;
 if op='queue' then
  if state not in ('','pending','pending_new','pending_stale','reported','approved','suspended','kulwa','due') then raise exception 'Filter tidak valid.';end if;
  -- Existing member-list owns registration counts and payment configuration.
  base:=hajji_ticket_private.admin('member-list',jsonb_build_object('offset',0,'status','approved','search',query));
  return (
   with game_rows as (
     select gr.id,gr.created,gr.status,gr.access_suspended,
       h.created_at as last_at,h.outcome as last_outcome,h.next_follow_up_on as next_on,
       jsonb_build_object('id',gr.id,'name',gr.name,'phone',gr.phone,'email',gr.email,'program',gr.program,'avatar',gr.avatar,'status',gr.status,'amount',gr.amount,'discount',gr.discount,'referrer_id',gr.referrer_id,'referral_commission',gr.referral_commission,'payment_method',gr.payment_method,'transfer_destination',gr.transfer_destination,'reference',gr.reference,'bank_reference',gr.bank_reference,'created',gr.created,'claimed',gr.claimed,'approved',gr.approved,'access_suspended',gr.access_suspended,'updated_at',gr.updated_at,
        'referrer_name',(select rr.name from hajji_ticket_private.registrations rr where rr.id=gr.referrer_id),
        'manual_registration',(exists(select 1 from hajji_ticket_private.audit a where a.registration_id=gr.id and a.action='manual-checkout') and not exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test)),
        'delete_block_reason',case when gr.status='approved' or gr.approved is not null or gr.bank_reference is not null then 'paid' when exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=gr.id and not q.is_test) then 'real_qris' when exists(select 1 from hajji_ticket_private.registrations child where child.referrer_id=gr.id) then 'referrals' else null end,
        'kind','game','kulwa_registered',exists(select 1 from hajji_ticket_private.kulwa_leads l where l.converted_registration_id=gr.id),
        'crm',jsonb_build_object('last_at',h.created_at,'outcome',h.outcome,'next_on',h.next_follow_up_on)) as entry
     from hajji_ticket_private.registrations gr
     left join lateral(select ch.created_at,ch.outcome,ch.next_follow_up_on from hajji_ticket_private.admin_contact_history ch where ch.registration_id=gr.id order by ch.created_at desc,ch.id desc limit 1) h on true
   ), leads as (
     select l.id::text as id,l.created_at as created,'lead'::text status,false as access_suspended,
       h.created_at as last_at,h.outcome as last_outcome,h.next_follow_up_on as next_on,
       jsonb_build_object('id',l.id,'name',l.name,'email',l.email,'phone',l.phone,'created',l.created_at,'referrer_id',l.affiliate_id,'source_code',l.source_code,'referrer_name',(select rr.name from hajji_ticket_private.registrations rr where rr.id=l.affiliate_id),'kind','kulwa','status','lead',
        'crm',jsonb_build_object('last_at',h.created_at,'outcome',h.outcome,'next_on',h.next_follow_up_on)) as entry
     from hajji_ticket_private.kulwa_leads l
     left join lateral(select ch.created_at,ch.outcome,ch.next_follow_up_on from hajji_ticket_private.admin_contact_history ch where ch.lead_id=l.id order by ch.created_at desc,ch.id desc limit 1) h on true
     where not exists(select 1 from hajji_ticket_private.registrations gr where gr.id=l.converted_registration_id)
   ), combined as (
     select * from game_rows union all select * from leads
   ), classified as (
     select c.*,
       c.status='pending' and not c.access_suspended and coalesce(c.last_outcome,'') not in ('dont_contact','not_interested','payment_claimed') as followable,
       c.status in ('lead','pending') and not c.access_suspended and coalesce(c.last_outcome,'') not in ('dont_contact','not_interested','payment_claimed') and coalesce(c.next_on<=today_wib,false) as due
     from combined c
   ), matched as (
     select c.*,
      case
        when c.status='reported' and not c.access_suspended then 0
        when coalesce(c.due,false) then 1
        when c.followable and c.created>=now()-interval '24 hours' then 2
        when c.followable and c.next_on is null then 3
        when c.followable then 4
        when c.status='pending' then 5
        when c.status='lead' then 6
        when c.status='approved' and not c.access_suspended then 7
        else 8 end as priority
     from classified c
     where (state='' or (state='suspended' and c.access_suspended) or (state=c.status and c.status<>'lead' and (c.status<>'approved' or not c.access_suspended))
       or (state='kulwa' and c.status='lead')
       or (state='pending_new' and c.followable and c.created>=now()-interval '24 hours')
       or (state='pending_stale' and c.followable and c.created<now()-interval '24 hours')
       or (state='due' and c.due))
       and (query='' or position(lower(query) in lower(coalesce(c.entry->>'name','')||' '||coalesce(c.entry->>'phone','')||' '||c.id||' '||coalesce(c.entry->>'email','')))>0)
   ), paged as (
     select m.*,row_number() over(order by m.priority,
       case when m.priority=1 then m.next_on end asc,
       case when m.priority in (0,2,3,4,5) then m.created end asc,
       case when m.priority in (6,7,8) then m.created end desc,m.id) as ordinal
     from matched m
   )
   select base||jsonb_build_object(
     'total',(select count(*) from matched),
     'rows',(select coalesce(jsonb_agg(p.entry order by p.ordinal),'[]'::jsonb) from paged p where p.ordinal>offs and p.ordinal<=offs+25),
     'crm_counts',jsonb_build_object(
        'pending_new',(select count(*) from classified c where c.followable and c.created>=now()-interval '24 hours'),
        'pending_stale',(select count(*) from classified c where c.followable and c.created<now()-interval '24 hours'),
        'due',(select count(*) from classified c where c.due),
        'reported',(select count(*) from classified c where c.status='reported' and not c.access_suspended),
        'kulwa',(select count(*) from classified c where c.status='lead')
     )
   )
  );
 end if;
 if op not in ('history','record') or kind not in ('game','kulwa') then raise exception 'Operasi CRM tidak valid.';end if;
 if kind='game' then
   select r.status,r.access_suspended into payment_state,suspended from hajji_ticket_private.registrations r where r.id=rid;
   if not found then raise exception 'Member tidak ditemukan.';end if;
 else
   if rid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Peserta KULWA tidak valid.';end if;
   lead:=rid::uuid;
   select l.converted_registration_id into linked from hajji_ticket_private.kulwa_leads l where l.id=lead;
   if not found then raise exception 'Peserta KULWA tidak ditemukan.';end if;
 end if;
 if op='record' then
  if data->'contact_confirmed' is distinct from 'true'::jsonb then raise exception 'Catat hanya interaksi yang benar-benar dilakukan.';end if;
  if kind='game' and (payment_state<>'pending' or suspended) then raise exception 'Pendaftaran tidak lagi menunggu pembayaran. Muat ulang.';end if;
  if kind='kulwa' and linked is not null then raise exception 'Peserta sudah menjadi pendaftar. Muat ulang.';end if;
  if kind='game' and data->>'contact_basis' is distinct from 'payment_support' or kind='kulwa' and data->>'contact_basis' is distinct from 'inbound_or_explicit_permission' then raise exception 'Dasar interaksi tidak valid.';end if;
  if outcome not in ('sent','replied','payment_issue','payment_claimed','not_interested','dont_contact') or (kind='kulwa' and outcome in ('payment_issue','payment_claimed')) or char_length(notes)>500 then raise exception 'Isi hasil atau catatan yang valid.';end if;
  if nullif(data->>'next_on','') is not null then
    if data->>'next_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Tanggal follow up tidak valid.';end if;
    next_on:=(data->>'next_on')::date;
    if next_on<today_wib or next_on>today_wib+365 or outcome in ('not_interested','dont_contact','payment_claimed') then raise exception 'Jadwal follow up tidak valid untuk hasil ini.';end if;
  end if;
  if coalesce(data->>'request_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'ID pencatatan tidak valid.';end if;
  req:=(data->>'request_id')::uuid;
  if exists(select 1 from hajji_ticket_private.admin_contact_history h where h.request_id=req and (h.registration_id is distinct from case when kind='game' then rid else null end or h.lead_id is distinct from lead)) then raise exception 'ID pencatatan telah digunakan.';end if;
  -- Serialize per recipient so opt-out cannot be overwritten by a racing record.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('admin-crm:'||kind||':'||rid,0));
  if kind='game' then
    select r.status,r.access_suspended into payment_state,suspended from hajji_ticket_private.registrations r where r.id=rid for share;
    if not found or payment_state<>'pending' or suspended then raise exception 'Pendaftaran tidak lagi menunggu pembayaran. Muat ulang.';end if;
  else
    select l.converted_registration_id into linked from hajji_ticket_private.kulwa_leads l where l.id=lead for share;
    if not found or linked is not null then raise exception 'Peserta sudah berubah. Muat ulang.';end if;
  end if;
  if not exists(select 1 from hajji_ticket_private.admin_contact_history h where h.request_id=req) and
   (select h.outcome from hajji_ticket_private.admin_contact_history h where (kind='game' and h.registration_id=rid) or (kind='kulwa' and h.lead_id=lead) order by h.created_at desc,h.id desc limit 1) in ('dont_contact','not_interested','payment_claimed')
  then raise exception 'Kontak telah dihentikan atau menunggu pemeriksaan pembayaran. Tidak dapat mencatat follow up baru.';end if;
  insert into hajji_ticket_private.admin_contact_history(request_id,registration_id,lead_id,actor,outcome,note,next_follow_up_on,contact_basis)
   values(req,case when kind='game' then rid else null end,lead,uid,outcome,notes,next_on,data->>'contact_basis')
   on conflict(request_id) do nothing;
  if not exists(select 1 from hajji_ticket_private.admin_contact_history h where h.request_id=req and
    h.registration_id is not distinct from (case when kind='game' then rid else null end) and h.lead_id is not distinct from lead and
    h.outcome=crm.outcome and h.note=crm.notes and h.next_follow_up_on is not distinct from crm.next_on and h.contact_basis=(data->>'contact_basis'))
  then raise exception 'ID pencatatan telah digunakan untuk interaksi yang berbeda.';end if;
 end if;
 return jsonb_build_object('history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id desc),'[]'::jsonb) from (
   select c.id,c.created_at,c.outcome,c.note,c.next_follow_up_on,c.contact_basis from hajji_ticket_private.admin_contact_history c
   where (kind='game' and c.registration_id=rid) or (kind='kulwa' and c.lead_id=lead)
   order by c.created_at desc,c.id desc limit 30
 ) h));
end
$$;

-- Public wrapper only forwards to the private, guarded implementation.
create or replace function public.hajji_admin_crm(op text,data jsonb)
returns jsonb language sql security invoker set search_path to '' as $$
 select hajji_ticket_private.admin_crm(op,data)
$$;
revoke all on function hajji_ticket_private.admin_crm(text,jsonb) from public,anon,authenticated;
revoke all on function public.hajji_admin_crm(text,jsonb) from public,anon,authenticated;
grant execute on function hajji_ticket_private.admin_crm(text,jsonb) to authenticated;
grant execute on function public.hajji_admin_crm(text,jsonb) to authenticated;
