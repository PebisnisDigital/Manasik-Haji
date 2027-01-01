import { describe, expect, it } from 'vitest';
import { deriveMemberMission, loadMemberMission } from '../src/memberMissionState.ts';

const campaign = (ready = true, packages: unknown[] = [], enabled = true) =>
  ({ affiliate_ready: ready, packages, enabled });
const connection = (status = 'none', platform?: string) =>
  ({ status, platform: platform ?? null, ...(status === 'connected' ? { accountId: 'test-owned-account' } : {}) });
const pack = (destination = 'threads', published = 0, dispatch_state = 'approved', cancelled = 0, total = 150) =>
  ({ destination, published, dispatch_state, cancelled, total, issues: 0 });

describe('member mission progress reflects server-owned state only', () => {
  it('starts with personal codes and then a channel choice', () => {
    expect(deriveMemberMission(campaign(false), connection())).toMatchObject({ stage: 'codes', codesReady: false, connected: false });
    expect(deriveMemberMission(campaign(), connection())).toMatchObject({ stage: 'choose', codesReady: true, connected: false });
  });

  it('resumes selected QR/authorization without claiming connection success', () => {
    for (const platform of ['whatsapp', 'threads', 'instagram']) {
      for (const status of ['pending', 'processing']) {
        expect(deriveMemberMission(campaign(), connection(status, platform))).toMatchObject({
          stage: 'connect', platform, connected: false, campaignApproved: false,
        });
      }
    }
  });

  it('requires verified connection, ready codes, and enabled activation', () => {
    expect(deriveMemberMission(campaign(), connection('connected', 'whatsapp'))).toMatchObject({
      stage: 'activate', connected: true, campaignApproved: false,
    });
    expect(deriveMemberMission(campaign(false), connection('connected', 'threads'))).toMatchObject({
      stage: 'codes', connected: true, codesReady: false,
    });
    expect(deriveMemberMission(campaign(true, [], false), connection('connected', 'threads'))).toMatchObject({ stage: 'recover' });
  });

  it('treats Instagram connection as distinct from publishing readiness', () => {
    expect(deriveMemberMission(campaign(), connection('connected', 'instagram'))).toMatchObject({ stage: 'activate', platform: 'instagram', connected: true, campaignApproved: false, published: 0, total: 0 });
    expect(deriveMemberMission(campaign(true, [pack('instagram', 0, 'approved', 0, 30)]), connection('connected', 'instagram'))).toMatchObject({ stage: 'active', campaignApproved:true,total:30 });
    expect(deriveMemberMission(campaign(true, [pack('status')]), connection('connected', 'instagram'))).toMatchObject({ stage: 'recover', campaignApproved: false, published: 0, total: 0 });
    expect(deriveMemberMission(campaign(), connection('disconnected', 'instagram')).message).toContain('Instagram terputus');
  });

  it('reports real publication counts for an approved matching package, including zero posts', () => {
    for (const published of [0, 42]) {
      expect(deriveMemberMission(campaign(true, [pack('wa_status', published, 'approved', 0, 120)]), connection('connected', 'whatsapp'))).toMatchObject({
        stage: 'active', platform: 'whatsapp', campaignApproved: true, published, total: 120,
      });
    }
    expect(deriveMemberMission(campaign(true, [pack()]), connection('connected', 'whatsapp'))).toMatchObject({ stage: 'recover', campaignApproved: false, published: 0, total: 0 });
    expect(deriveMemberMission(campaign(true, [pack('wa_group')]), connection('connected', 'whatsapp'))).toMatchObject({ stage: 'recover', campaignApproved: false, published: 0, total: 0 });
  });

  it('never promises that active means posts have already been published or money earned', () => {
    const state = deriveMemberMission(campaign(true, [pack('threads', 0)]), connection('connected', 'threads'));
    expect(state.published).toBe(0);
    expect(state.stage).toBe('active');
    expect(state.message).toContain('Pantau progres konten');
  });

  it('recognizes actual full completion only when all matching packages are approved and fully published', () => {
    expect(deriveMemberMission(campaign(true, [pack('threads', 150)]), connection('connected', 'threads'))).toMatchObject({
      stage: 'complete', campaignApproved: true, published: 150, total: 150,
    });
    expect(deriveMemberMission(campaign(true, [pack('threads', 149, 'approved', 1)]), connection('connected', 'threads'))).toMatchObject({
      stage: 'active', published: 149, total: 150,
    });
    expect(deriveMemberMission(campaign(true, [pack('threads', 150), pack('threads', 0)]), connection('connected', 'threads'))).toMatchObject({
      stage: 'active', published: 150, total: 300,
    });
  });

  it('recognizes stopped, disconnected, cancellation, and revocation without inviting duplicate activation', () => {
    for (const p of [pack('threads', 15, 'paused'), pack('threads', 0, 'approved', 150), pack('threads', 0, 'unapproved'), pack('threads', 0, 'approved', 0, 0)]) {
      expect(deriveMemberMission(campaign(true, [p]), connection('connected', 'threads'))).toMatchObject({ stage: 'recover', campaignApproved: false });
    }
    for (const status of ['disconnected', 'disconnecting']) {
      expect(deriveMemberMission(campaign(true, [pack('wa_status', 10)]), connection(status, 'whatsapp'))).toMatchObject({ stage: 'recover', campaignApproved: false, connected: false, published: 10 });
    }
    expect(deriveMemberMission(campaign(true, [pack()]), { ...connection('connected', 'threads'), disconnectRequested: true }))
      .toMatchObject({ stage: 'recover', campaignApproved: false, connected: false });
    expect(deriveMemberMission(campaign(true, [pack()]), connection())).toMatchObject({ stage: 'recover', campaignApproved: false });
  });

  it('never resets an existing approved campaign solely because code readiness has changed', () => {
    expect(deriveMemberMission(campaign(false, [pack()]), connection('connected', 'threads'))).toMatchObject({
      stage: 'active', codesReady: false, campaignApproved: true,
    });
  });

  it('fails closed for malformed responses rather than guessing progress', () => {
    const cases = [
      [{}, connection()],
      [campaign(), {}],
      [campaign(), { status: 'connected', platform: 'threads' }],
      [campaign(), connection('connected', 'other')],
      [campaign(), connection('unrecognized')],
      [campaign(true, [{ ...pack(), total: -1 }]), connection('connected', 'threads')],
      [campaign(true, [{ ...pack(), published: '15' }]), connection('connected', 'threads')],
      [campaign(true, [pack('threads', 149, 'approved', 2)]), connection('connected', 'threads')],
      [campaign(true, [{ ...pack(), dispatch_state: 'invented' }]), connection('connected', 'threads')],
    ];
    for (const [a, b] of cases) {
      expect(deriveMemberMission(a, b)).toMatchObject({ stage: 'unavailable', campaignApproved: false, connected: false });
    }
  });

  it('makes only same-origin status reads and never passes account identifiers or starts a campaign', async () => {
    const requests: string[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      requests.push(String(input));
      expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', cache: 'no-store', body: '{}' });
      return Response.json(String(input).endsWith('=auto-status') ? campaign(true, [pack('threads', 5)]) : connection('connected', 'threads'));
    };
    expect(await loadMemberMission(fetcher)).toMatchObject({ stage: 'active', published: 5 });
    expect(requests.sort()).toEqual(['/api/threads?action=auto-status', '/api/threads?action=status']);
  });

  it('does not expose partial state on auth rejection, network failure, or invalid JSON', async () => {
    for (const bad of [401, 403, 503]) {
      const fetcher: typeof fetch = async (input) => String(input).endsWith('=auto-status')
        ? Response.json(campaign(true, [pack('threads', 3)]))
        : new Response('failure', { status: bad });
      expect(await loadMemberMission(fetcher)).toMatchObject({ stage: 'unavailable', published: 0, total: 0, campaignApproved: false });
    }
    expect(await loadMemberMission(async () => { throw Error('network'); })).toMatchObject({ stage: 'unavailable', connected: false });
    expect(await loadMemberMission(async () => new Response('not json'))).toMatchObject({ stage: 'unavailable', connected: false });
  });
});

import {guide,deliveryInfo,salesLinks} from '../src/memberGuidance.ts';
describe('member home guidance',()=>{
 const member={eligible:true,enabled:true,code:'HJ-123456ABCDEF',coupon_code:'BONUS',parent_coupon_code:'MAUCUAN',parent_coupons:[{code:'MAUCUAN'}],contest_enabled:true,contest_code:'RINA'};
 it('keeps manual, contest and private login links separate',()=>{
  expect(salesLinks(member)).toEqual({sale:'https://autojualan.biz.id/?ref=HJ-123456ABCDEF',coupon:'BONUS',contest:'https://autojualan.biz.id/50juta/RINA'});
  expect(salesLinks({...member,code:'BUNDA'}).sale).toBe('https://autojualan.biz.id/bunda');
  expect(salesLinks({...member,parent_coupons:[]}).sale).toBe('');
  expect(salesLinks({...member,eligible:false})).toEqual({sale:'',coupon:'',contest:''});
  expect(salesLinks({...member,code:'bad/token'}).sale).toBe('');
 });
 it('counts only confirmed progress and distinguishes consent from connection',()=>{
  expect(guide(deriveMemberMission(campaign(false),connection())).count).toBe(0);
  const ig=guide(deriveMemberMission(campaign(),connection('connected','instagram')));
  expect(ig.count).toBe(3);expect(ig.text).toContain('belum aktif');
  const active=(n:number)=>guide(deriveMemberMission(campaign(true,[pack('threads',n)]),connection('connected','threads')));
  expect(active(0).count).toBe(4);expect(active(1).count).toBe(5);
 });
 it('only reports recovery after a later confirmed post in the same package',()=>{
  const row={issues:1,failed_count:1,latest_failed_at:'2026-12-01T08:00:00Z',last_published_at:'2026-12-01T09:00:00Z',next_schedule_at:'2026-12-02T08:00:00Z'};
  expect(deliveryInfo([row]).join(' ')).toMatch(/WIB.*berhasil/);
  expect(deliveryInfo([row]).join(' ')).toContain('setelah kendala');
  expect(deliveryInfo([row,row]).join(' ')).not.toContain('setelah kendala');
  expect(deliveryInfo([{...row,last_published_at:null}]).join(' ')).not.toContain('setelah kendala');
  expect(deliveryInfo([{issues:1,uncertain_count:1}]).join(' ')).toContain('belum terkonfirmasi');
 });
});

describe('renewal after a completed campaign',()=>{
  const closed=pack('threads',145,'approved',5,150);
  it('offers renewal for authoritative mixed terminal package and preserves historical counts',()=>{
    const state=deriveMemberMission({...campaign(true,[closed]),renewal_available:true},connection('connected','threads'));
    expect(state).toMatchObject({stage:'complete',renewable:true,connected:true,campaignApproved:true,published:145,total:150});
  });
  it('never offers renewal on missing server permission, disconnected account or wrong platform',()=>{
    expect(deriveMemberMission(campaign(true,[closed]),connection('connected','threads')).renewable).toBeUndefined();
    expect(deriveMemberMission({...campaign(true,[closed]),renewal_available:true},connection('disconnected','threads')).renewable).toBeUndefined();
    expect(deriveMemberMission({...campaign(true,[closed]),renewal_available:true},connection('connected','instagram')).renewable).toBeUndefined();
  });
});
