import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {isSalesDashboardData,isFinanceData,salesConversionText} from '../src/salesDashboard.ts';

const report={
 days:7,as_of:'2026-12-25T17:22:30.522798+00:00',start_at:'2026-12-19T17:00:00+00:00',
 kulwa:{leads:33,linked:0,linked_paid:0,unlinked_affiliate_consent:0},
 sales:{gross:206000,reported:0,approvals:2,cohort_paid:2,pending_older:23,registrations:4,pending_amount:4835000,pending_recent:1,selling_affiliates:1,affiliate_approvals:1},
 traffic:{visits:268,kulwa_visits:209,affiliate_links:31,registration_visits:59},
 affiliate:{active_affiliates:103},
 publication:{failed:63,cancelled:304,published:763,uncertain:1,threads_failed:25,whatsapp_failed:38,threads_published:589,whatsapp_published:174}
};
describe('sales dashboard',()=>{
 it('validates the fixed five financial totals and never treats missing data as zero',()=>{
  const finance={revenue_total:1000,revenue_today:200,revenue_yesterday:300,commission_unpaid:120,commission_paid:80};
  expect(isFinanceData(finance)).toBe(true);
  expect(isFinanceData({...finance,commission_paid:-1})).toBe(false);
  expect(isFinanceData({...finance,revenue_total:400})).toBe(false);
  expect(isFinanceData({...finance,commission_unpaid:undefined})).toBe(false);
  expect(isFinanceData(undefined)).toBe(false);
 });
 it('keeps calendar revenue and wallet liability independent of the selected period',()=>{
  const sql=readFileSync(new URL('../server/autojualan-admin-finance.sql',import.meta.url),'utf8');
  expect(sql).toContain('raw_app_meta_data');
  expect(sql).toContain('r.approved>=today_ts and r.approved<=ts');
  expect(sql).toContain('r.approved>=yesterday_ts and r.approved<today_ts');
  expect(sql).toContain('hajji_ticket_private.affiliate_wallet(id)');
  expect(sql).toContain("greatest(0,(wallet->>'earned')::bigint-(wallet->>'paid')::bigint)");
  expect(sql).toContain("'finance',to_jsonb(rt)||to_jsonb(ct)");
  expect(sql).not.toMatch(/\b(insert into|update hajji_ticket_private|delete from|truncate|alter table)\b/i);
 });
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

import {summarize,validLedger} from '../src/financeReport.ts';

describe('Admin finance statements',()=>{
 const entries=[
  {stamp:'2026-12-01T16:00:00Z',amount:20000,kind:'payout' as const,referral:0,own:0},
  {stamp:'2026-11-30T17:00:00Z',amount:75000,kind:'qris' as const,referral:0,own:22500},
  {stamp:'2026-11-30T16:59:59Z',amount:100000,kind:'transfer' as const,referral:30000,own:0}
 ];
 it('uses WIB months and distinguishes commission expense from settlement',()=>{
  expect(summarize(entries,'2026-11','profit').result).toBe(70000);
  expect(summarize(entries,'2026-12','profit').result).toBe(52500);
  expect(summarize(entries,'2026-12','cash').cash).toBe(55000);
  const b=summarize(entries,'2026-12','balance');
  expect([b.cash,b.unpaid,b.result]).toEqual([155000,32500,122500]);
  expect(b.cash-b.unpaid).toBe(summarize(entries,'','profit').result);
 });
 it('keeps manual income and expenses separate from sales, and capital outside profit',()=>{
  const base={stamp:'2026-12-01T15:00:00Z',description:'test',category:'test',own:0,referral:0};
  const mixed=[...entries,
   {...base,kind:'income' as const,amount:50000,id:'a'},
   {...base,kind:'expense' as const,amount:20000,id:'b'},
   {...base,kind:'capital_in' as const,amount:100000,id:'c'},
   {...base,kind:'capital_out' as const,amount:12000,id:'d'}
  ];
  expect(validLedger({as_of:'2026-12-31T12:00:00Z',entries:mixed})).toBe(true);
  const s=summarize(mixed,'','cash');
  expect([s.sales,s.gross,s.result,s.cash,s.equity,s.unpaid]).toEqual([2,175000,152500,273000,240500,32500]);
  expect(summarize(mixed,'2026-11','profit').result).toBe(70000);
  expect(summarize(mixed,'2026-12','balance').equity).toBe(s.equity);
 });
 it('distinguishes an empty report from incomplete or future entries',()=>{
  const as_of='2026-12-31T12:00:00Z';
  expect(validLedger({as_of,entries})).toBe(true);
  expect(validLedger({as_of,entries:[]})).toBe(true);
  for(const change of [{amount:null},{own:-1},{stamp:null},{stamp:'2027-01-01'},{kind:'unknown'}])
   expect(validLedger({as_of,entries:[{...entries[0],...change}]})).toBe(false);
 });
 it('keeps bank and QRIS setup in settings, separate from reports',()=>{
  const html=readFileSync(new URL('../admin.html',import.meta.url),'utf8');
  const payments=html.split('data-admin-page="payments"')[1].split('data-admin-page=')[0];
  expect(payments.match(/data-report=/g)).toHaveLength(3);
  expect(payments).not.toMatch(/<form|frActions|frExtra|#referrals|#tickets/);
  expect(payments).toContain('id="financeAdd"');
  expect(html).toMatch(/data-admin-page="settings"[\s\S]*?href="#settings\?section=payments"[\s\S]*?id="ticketSettings"[\s\S]*?id="qrisSettings"/);
 });
});
