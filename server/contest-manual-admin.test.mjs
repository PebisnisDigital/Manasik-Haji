import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync(new URL('./autojualan-contest-manual-admin.sql',import.meta.url),'utf8');
const branch=migration.split("IF op='manual-register' THEN")[1].split("IF op IS NULL OR op NOT IN ('issue','revoke','status','set-active')")[0];
test('manual contest enrollment is superadmin-only, requires explicit confirmation and accepts only identity fields',()=>{
 assert.match(migration,/auth\.uid\(\)/);assert.match(migration,/raw_app_meta_data->>'manasik_superadmin'='true'/);
 assert.match(branch,/data->'confirmed' IS DISTINCT FROM 'true'::jsonb/);
 assert.match(branch,/NOT IN \('name','email','phone','confirmed'\)/);
 assert.match(migration,/REVOKE ALL ON FUNCTION .* FROM PUBLIC,anon,authenticated/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION .* TO authenticated/);
});
test('manual participant creation is always free and never exposes a session or mutates a paid invoice',()=>{
 assert.match(branch,/'affiliate_only','female','affiliate_only',0,0,0,NULL,'unverified_browser'/);
 assert.match(branch,/hajji_ticket_private\.hash\(tok\)/);
 assert.doesNotMatch(branch,/UPDATE hajji_ticket_private\.registrations|INSERT INTO hajji_ticket_private\.contest_admin_magic_links|INSERT INTO hajji_ticket_private\.contest_admin_magic_sessions|UPDATE hajji_ticket_private\.affiliate_members/);
 const returned=branch.slice(branch.lastIndexOf('RETURN jsonb_build_object'));
 assert.doesNotMatch(returned,/'secret'|'href'|'token'|'group_url'/);
 assert.match(branch,/contest-manual-register/);
});
test('manual add serializes with public checkout, rejects ambiguous/partial identity and preserves disabled existing affiliate',()=>{
 assert.match(branch,/pg_advisory_xact_lock\(940621\)/);
 assert.match(branch,/contact_count>1/);assert.match(branch,/contact_count<>1/);
 assert.match(branch,/lower\(trim\(rr.email\)\)=mail AND hajji_ticket_private\.normalize_phone\(rr.phone\)=pn FOR UPDATE/);
 assert.match(branch,/possible_member\(nm,mail,pn\)/);
 assert.match(branch,/contest_enrollments\(registration_id\) VALUES\(r.id\) ON CONFLICT DO NOTHING/);
 assert.match(branch,/affiliate_members\(registration_id,requested_at,approved_at,active\) VALUES\(r.id,now\(\),now\(\),true\) ON CONFLICT\(registration_id\) DO NOTHING/);
 assert.match(branch,/'already_registered',already_registered/);
});
test('admin status returns only state and the existing Magic Link issue/revoke flow remains independently guarded',()=>{
 const status=migration.split("IF op='status' THEN\n   SELECT coalesce")[1].split("IF op='issue' THEN")[0];
 assert.match(status,/'magic_link_status',magic_state/);
 assert.match(status,/'access_suspended',r.access_suspended/);
 assert.match(status,/'contest_registered_at'/);
 assert.doesNotMatch(status,/'secret'|'token'|'href'|INSERT INTO|UPDATE hajji_ticket_private/);
 assert.match(migration,/IF op='issue' THEN[\s\S]*?contest_free_access\(r.id\)/);
 assert.match(migration,/UPDATE hajji_ticket_private\.contest_admin_magic_links SET revoked=true/);
});
test('free active toggle has explicit live role recheck under registration row lock, never updates a paid account',()=>{
 const toggle=migration.split("IF op='set-active' THEN")[1].split("IF op='status' THEN\n   SELECT coalesce")[0];
 assert.match(migration,/op<>'status' AND data->'confirmed' IS DISTINCT FROM 'true'::jsonb/);
 assert.match(migration,/WHERE id=data->>'id' FOR UPDATE/);
 assert.match(toggle,/jsonb_typeof\(data->'active'\) IS DISTINCT FROM 'boolean'/);
 assert.match(toggle,/NOT IN \('id','active','confirmed'\)/);
 assert.match(toggle,/r.access_suspended IS DISTINCT FROM false/);
 assert.match(toggle,/\(r.program IN \('hajj','umrah'\) AND r.status IN \('pending','reported'\)\)/);
 assert.match(toggle,/NOT hajji_ticket_private\.contest_free_access\(r.id\)/);
 assert.match(toggle,/UPDATE hajji_ticket_private\.affiliate_members/);
 assert.match(toggle,/approved_at=CASE WHEN \(data->>'active'\)::boolean THEN coalesce\(approved_at,now\(\)\) ELSE approved_at END/);
 assert.match(toggle,/WHERE registration_id=r.id RETURNING active/);
 assert.match(toggle,/affiliate_approve.*affiliate_disable/);
 assert.doesNotMatch(toggle,/UPDATE hajji_ticket_private\.registrations|UPDATE .*magic|r.status='approved'|INSERT INTO hajji_ticket_private\.contest_admin_magic_links/);
});
