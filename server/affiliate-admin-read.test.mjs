import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('./autojualan-affiliate-admin-read.sql',import.meta.url),'utf8');
const links=sql.split("IF op='links' THEN")[1].split("IF EXISTS(SELECT 1 FROM jsonb_object_keys(data)")[0];
const ledger=sql.split('WITH matches AS (')[1].split('INTO result FROM matches;')[0];

test('affiliate admin read RPC requires superadmin, exposes no payment mutation or credentials',()=>{
 assert.match(sql,/STABLE SECURITY DEFINER SET search_path=''/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/raw_app_meta_data->>'manasik_superadmin'='true'/);
 assert.match(sql,/REVOKE ALL ON FUNCTION .* FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION .* TO authenticated/);
 assert.doesNotMatch(sql,/\b(?:INSERT INTO|UPDATE hajji_ticket_private\.|DELETE FROM|TRUNCATE)\b/i);
 assert.doesNotMatch(sql,/secret_hash|token_hash|bank_reference|affiliate_payout_proofs|contest_admin_magic_links/);
});

test('registration ledger uses persisted attribution/coupon/price/commission and never counts free enrollments',()=>{
 assert.match(ledger,/r\.referrer_id,owner_row\.name AS referrer_name,am\.code AS affiliate_code/);
 assert.match(ledger,/r\.coupon_code,r\.payment_method,r\.referral_commission/);
 assert.match(ledger,/r\.amount,r\.discount,r\.created,r\.approved/);
 assert.match(ledger,/r\.program IN \('hajj','umrah'\) AND r\.status IN \('pending','reported','approved'\) AND r\.amount>=1000/);
 assert.match(ledger,/r\.referrer_id IS NOT NULL AND r\.status='approved'.*?r\.referral_commission ELSE 0 END AS commission_earned/);
 assert.match(ledger,/r\.referrer_id IS NOT NULL AND r\.status IN \('pending','reported'\).*?r\.referral_commission ELSE 0 END AS commission_pending/);
 assert.doesNotMatch(ledger,/commission_percent|quote_coupon|contest_invitation_attributions/);
 assert.match(ledger,/sum\(commission_earned\),0/);
 assert.match(ledger,/sum\(commission_pending\),0/);
});

test('ledger filters by exact status/source, bounds pages, and summarizes all matching records',()=>{
 assert.match(sql,/page_no NOT BETWEEN 0 AND 10000 OR page_size_value NOT BETWEEN 1 AND 100/);
 assert.match(sql,/length\(coalesce\(data->>'search',''\)\)>120/);
 assert.match(ledger,/status_filter='all' OR r\.status=status_filter/);
 assert.match(ledger,/source_filter='affiliate' AND r\.referrer_id IS NOT NULL/);
 assert.match(ledger,/source_filter='organic' AND r\.referrer_id IS NULL/);
 assert.match(ledger,/r\.referrer_id=member_filter/);
 assert.match(ledger,/normalize_phone\(r\.phone\)/);
 assert.match(ledger,/ORDER BY created DESC,id DESC OFFSET page_no\*page_size_value LIMIT page_size_value/);
 assert.match(ledger,/'total',count\(\*\).*?'page',page_no/);
});

test('only actual alias owners get ready public links; direct HJ fallback and contest attribution stay separate',()=>{
 assert.match(links,/coalesce\(nullif\(upper\(trim\(m\.code\)\),''\),r\.id\) AS sales_code/);
 assert.match(links,/affiliate_aliases a WHERE a\.code=p\.sales_code AND a\.registration_id=p\.id/);
 assert.match(links,/THEN 'https:\/\/autojualan\.biz\.id\/\?ref='\|\|v\.sales_code/);
 assert.match(links,/'https:\/\/autojualan\.biz\.id\/'\|\|lower\(v\.sales_code\)/);
 assert.match(links,/'https:\/\/autojualan\.biz\.id\/50juta\/'\|\|v\.contest_code/);
 assert.match(links,/affiliate_owner\(v\.sales_code\)=v\.id/);
 assert.match(links,/affiliate_owner\(v\.coupon_code\)=v\.id/);
 assert.match(links,/affiliate_owner\(v\.contest_code\)=v\.id/);
 assert.match(links,/v\.program_enabled AND v\.parent_enabled/);
 assert.doesNotMatch(links,/akses-member|#token/);
});
