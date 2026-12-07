import test from 'node:test';
import assert from 'node:assert/strict';
import { kulwaContentBank, renderKulwaContent } from './kulwaContentV3.mjs';
test('bank contains 300 slots and 45 invitation links only', () => {
  assert.equal(kulwaContentBank.rows.length, 300);
  assert.equal(new Set(kulwaContentBank.rows.map(r=>r.id)).size, 300);
  assert.equal(kulwaContentBank.rows.filter(r=>r.stage==='lead').length, 45);
  for(const r of kulwaContentBank.rows) {
    const rendered = renderKulwaContent(r.id, {affiliateCode:'fixture-affiliate', verifiedAccountMapping:true, groupPermission:true});
    assert.equal(rendered.body.includes('https://hajji.digital/kulwa/fixture-affiliate'), r.stage==='lead');
    assert.equal(rendered.body.includes('{{link_kulwa}}'), false);
    assert.equal(rendered.topic, '');
  }
});
test('invitation fails closed without verified code', () => {
  const id=kulwaContentBank.rows.find(r=>r.stage==='lead'&&r.channel==='threads').id;
  assert.throws(()=>renderKulwaContent(id));
  assert.throws(()=>renderKulwaContent(id,{affiliateCode:'fixture',verifiedAccountMapping:false}));
  assert.throws(()=>renderKulwaContent(id,{affiliateCode:'../bad',verifiedAccountMapping:true}));
});
test('group content requires explicit permission', () => {
  const id=kulwaContentBank.rows.find(r=>r.channel==='wa_group').id;
  assert.throws(()=>renderKulwaContent(id), /permission/i);
});

test('invitation code conforms to the public KULWA route', () => {
  const id = kulwaContentBank.rows.find(r => r.stage === 'lead' && r.channel === 'threads').id;
  const render = affiliateCode => renderKulwaContent(id, { affiliateCode, verifiedAccountMapping: true });
  for (const code of ['Ab9', 'a'.repeat(30), 'fixture-affiliate']) {
    assert.ok(render(code).body.includes('https://hajji.digital/kulwa/' + code));
  }
  for (const code of ['ab', '_demo', 'demo_01', '-demo', 'a'.repeat(31), 'demo\n', ' demo', 'demo/other']) {
    assert.throws(() => render(code), /Verified affiliate code required/);
  }
});
