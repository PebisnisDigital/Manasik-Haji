import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {isSalesDashboardData,salesConversionText} from '../src/salesDashboard.ts';

const report={
 days:7,as_of:'2026-12-25T17:22:30.522798+00:00',start_at:'2026-12-19T17:00:00+00:00',
 kulwa:{leads:33,linked:0,linked_paid:0,unlinked_affiliate_consent:0},
 sales:{gross:206000,reported:0,approvals:2,cohort_paid:2,pending_older:23,registrations:4,pending_amount:4835000,pending_recent:1,selling_affiliates:1,affiliate_approvals:1},
 traffic:{visits:268,kulwa_visits:209,affiliate_links:31,registration_visits:59},
 affiliate:{active_affiliates:103},
 publication:{failed:63,cancelled:304,published:763,uncertain:1,threads_failed:25,whatsapp_failed:38,threads_published:589,whatsapp_published:174}
};
describe('sales dashboard',()=>{
 it('accepts an aggregate-only response with its requested calendar period',()=>{
  expect(isSalesDashboardData(report,7)).toBe(true);
  expect(isSalesDashboardData(report,30)).toBe(false);
  expect(isSalesDashboardData({...report,sales:{...report.sales,gross:-1}},7)).toBe(false);
  expect(isSalesDashboardData({...report,traffic:null},7)).toBe(false);
 });
 it('does not invent a conversion percentage or accept impossible cohort counts',()=>{
  expect(salesConversionText(0,0)).toBe('—');
  expect(salesConversionText(4,2)).toBe('50%');
  expect(salesConversionText(3,2)).toBe('66,7%');
  expect(isSalesDashboardData({...report,sales:{...report.sales,cohort_paid:5}},7)).toBe(false);
  expect(isSalesDashboardData({...report,kulwa:{...report.kulwa,linked:34}},7)).toBe(false);
 });
 it('guards the read-only aggregate RPC with verified app metadata before any business query',()=>{
  const sql=readFileSync(new URL('../server/autojualan-sales-dashboard.sql',import.meta.url),'utf8');
  expect(sql).toMatch(/uid is null or not exists/i);
  expect(sql).toMatch(/raw_app_meta_data->>'manasik_superadmin'='true'/);
  expect(sql).toMatch(/raise exception 'Akses superadmin diperlukan\.' using errcode='42501'/);
  expect(sql).toMatch(/revoke all on function public\.hajji_sales_dashboard_admin\(integer\) from public, anon, authenticated/i);
  expect(sql).toMatch(/grant execute on function public\.hajji_sales_dashboard_admin\(integer\) to authenticated/i);
  const body=sql.split('$function$')[1];
  expect(body).not.toMatch(/\b(insert into|update hajji_ticket_private|delete from|truncate|alter table)\b/i);
  expect(body).not.toMatch(/\br\.(email|phone|name)\b/i);
  expect(body).toMatch(/r\.created>=start_ts/);
  expect(body).toMatch(/r\.approved>=start_ts/);
  expect(body).toMatch(/Asia\/Jakarta/);
 });
});
