-- Read-only reference query for a trusted server-side transaction.
-- Bind $1 = verified provider account ID; $2 = exact selected target ID.
-- Do not expose this query or its results via a public endpoint.
select c.account_id, c.platform, c.status, c.consent_at is not null as consent,
       a.code as affiliate_code,
       coalesce(a.active and a.approved_at is not null and r.status='approved'
         and not r.access_suspended and a.code ~* '^[a-z0-9][a-z0-9-]{2,29}$'
         and hajji_ticket_private.affiliate_owner(a.code)=c.registration_id,false) as owner_verified,
       hajji_ticket_private.autojualan_allowed(c.registration_id) as auto_allowed,
       exists(select 1 from hajji_ticket_private.autojualan_campaigns k
          where k.auto_registration_id=c.registration_id and k.auto_target_id=$2
          and k.platform=c.platform and k.auto_closed_at is null and k.dispatch_state='approved') as campaign_approved,
       (c.platform='threads' and $2='feed' or c.platform='whatsapp' and exists(
          select 1 from jsonb_array_elements(c.targets) t where t->>'id'=$2
          and ((t->>'type'='status' and $2='status') or (t->>'type'='group' and $2 like '%@g.us'))
       )) as target_allowed,
       $2::text as target_id,
       exists(select 1 from hajji_ticket_private.kulwa_settings where id and enabled and group_url<>'') as kulwa_open,
       exists(select 1 from hajji_ticket_private.referral_settings where id and enabled) as referral_enabled
from hajji_ticket_private.threads_connections c
join hajji_ticket_private.registrations r on r.id=c.registration_id
left join hajji_ticket_private.affiliate_members a on a.registration_id=r.id
where c.account_id=$1 and c.status='connected' and c.disconnect_requested_at is null;
