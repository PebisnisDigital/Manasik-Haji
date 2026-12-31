-- Only the Member list opts into chronological order. Leave CRM follow-up priorities intact.
-- Change the window ordering before pagination without replacing other CRM logic or grants.
do $migration$
declare
  definition text := pg_get_functiondef('hajji_ticket_private.admin_crm(text,jsonb)'::regprocedure);
  original constant text := 'row_number() over(order by m.priority,';
  chronological constant text := $sort$row_number() over(order by
       case when data->>'sort'='registered_desc' and data->>'product'='autojualan' then m.created end desc nulls last,
       case when data->>'sort'='registered_desc' and data->>'product'='autojualan' then m.id end asc,
       m.priority,$sort$;
begin
  if position(chronological in definition)>0 then return; end if;
  if array_length(string_to_array(definition,original),1) is distinct from 2 then
    raise exception 'Unexpected CRM pagination definition';
  end if;
  execute replace(definition,original,chronological);
end;
$migration$;
