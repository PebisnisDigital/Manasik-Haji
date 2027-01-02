import {describe,it,expect,vi,afterEach} from 'vitest';
import {
  safeReferral,publicEntry,parsePublicEntry,nextPublicEntry,entryHref,chooseLaunchTarget,pushReferralTarget,upgradeDestination,
  readPublicEntry,rememberPublicEntry,rememberVerifiedMember,hasMemberHint,clearMemberHint,
  rememberStandaloneLaunch,hasStandaloneLaunch,clearStandaloneLaunch,type PublicStage,type LaunchAuth,
} from '../src/appLaunch.ts';

const install = vi.hoisted(() => ({initMemberInstall:vi.fn(), memberInstallAvailable:vi.fn(()=>true), mountMemberInstallNotice:vi.fn(), runningInstalled:vi.fn(()=>false)}));
vi.mock('../src/area/install.ts',()=>install);
vi.mock('../src/cityMemberAccess.ts',()=>({checkCityAccess:vi.fn()}));
const push=vi.hoisted(()=>({decodeKey:vi.fn(),equalKeys:vi.fn(),pushSupported:vi.fn(()=>true),requestPush:vi.fn(async()=>({active:false,visitorEligible:false})),worker:vi.fn()}));
vi.mock('../src/memberPush.ts',()=>push);
import {mountPublicApplication} from '../src/publicApp.ts';

const url=(path:string)=>new URL(path,'https://autojualan.biz.id');
const launch=(overrides:Partial<Parameters<typeof chooseLaunchTarget>[0]>={})=>chooseLaunchTarget({
  standalone:true,stage:'lp',url:url('/'),saved:null,memberHint:false,access:'denied',...overrides,
});
afterEach(()=>vi.unstubAllGlobals());
describe('AUTOJUALAN unified installed app launch',()=>{
 it('leaves normal browser LP on the LP and routes a genuine icon launch by saved funnel',()=>{
   expect(launch({standalone:false,saved:{stage:'contest',ref:'RINA01'}})).toBeNull();
   expect(launch()).toBeNull();
   expect(launch({saved:{stage:'lp',ref:'RINA01'}})).toBe('/?ref=RINA01');
   expect(launch({saved:{stage:'contest',ref:'RINA01'}})).toBe('/50juta/rina01');
   expect(launch({saved:{stage:'contest',ref:''}})).toBe('/50juta');
   expect(launch({stage:'contest',url:url('/50juta')})).toBeNull();
 });
 it('uses only the current verified server membership status for member access',()=>{
   for(const access of ['affiliate_only','approved'] as LaunchAuth[]){
     expect(launch({access,saved:{stage:'contest',ref:'RINA01'}})).toBe('/member-area');
     expect(launch({access,stage:'contest',url:url('/50juta')})).toBe('/member-area');
   }
   expect(launch({memberHint:true,access:'denied'})).toBe('/member-area?access=1');
   expect(launch({memberHint:true,access:'unavailable'})).toBeNull();
   expect(launch({access:'admin'})).toBeNull();
 });
 it('does not intercept links carrying explicit intent, including referral, payment and magic access',()=>{
   const paths=['/?ref=RINA01','/rina01','/?open-checkout=1','/?resume-payment=1','/?member=required','/?mitra=travel','/?access=1','#token=secret','/?aj-push=1'];
   for(const path of paths)expect(launch({url:url(path),access:'approved'})).toBeNull();
   expect(launch({stage:'contest',url:url('/50juta/rina01'),access:'approved'})).toBeNull();
   expect(launch({stage:'contest',url:url('/50juta?aj-push=1'),access:'approved'})).toBeNull();
 });
 it('persists only a validated referral code in its own funnel',()=>{
   expect(publicEntry('lp',url('/rina01?ref=OTHER&token=secret'))).toEqual({stage:'lp',ref:'RINA01'});
   expect(publicEntry('contest',url('/50juta/rina01?ref=OTHER'))).toEqual({stage:'contest',ref:'RINA01'});
   expect(publicEntry('contest',url('/50juta?ref=RINA01'))).toEqual({stage:'contest',ref:'RINA01'});
   expect(publicEntry('lp',url('/lp2'))).toEqual({stage:'lp',ref:''});
   expect(nextPublicEntry({stage:'contest',ref:'RINA01'},{stage:'contest',ref:''})).toEqual({stage:'contest',ref:'RINA01'});
   expect(nextPublicEntry({stage:'contest',ref:'RINA01'},{stage:'lp',ref:''})).toEqual({stage:'lp',ref:''});
   expect(parsePublicEntry('{"stage":"member","ref":"RINA01","token":"secret"}')).toBeNull();
   expect(parsePublicEntry('{"stage":"contest","ref":"//evil.example","token":"secret"}')).toEqual({stage:'contest',ref:''});
   expect(entryHref({stage:'contest',ref:'//evil.example'})).toBe('/50juta');
   expect(safeReferral('HJ-123456789012')).toBe('');
 });
 it('retains each public funnel attribution for a targeted notification, without changing its destination',()=>{
   expect(pushReferralTarget(url('/?aj-push=1'),'lp',{stage:'lp',ref:'ABC123'})).toBe('/?aj-push=1&ref=ABC123');
   expect(pushReferralTarget(url('/50juta?aj-push=1'),'contest',{stage:'contest',ref:'ABC123'})).toBe('/50juta/abc123?aj-push=1');
   expect(pushReferralTarget(url('/50juta?aj-push=1'),'contest',{stage:'lp',ref:'ABC123'})).toBeNull();
   expect(pushReferralTarget(url('/?aj-push=1&ref=NEW111'),'lp',{stage:'lp',ref:'ABC123'})).toBeNull();
   expect(pushReferralTarget(url('/?aj-push=1&token=secret'),'lp',{stage:'lp',ref:'ABC123'})).toBeNull();
 });
 it('keeps only local non-identifying hints and clears member hint at logout',()=>{
   const map=new Map<string,string>();
   vi.stubGlobal('localStorage',{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)});
   rememberPublicEntry({stage:'lp',ref:'RINA01'});
   rememberPublicEntry({stage:'contest',ref:'SARI01'});
   expect(readPublicEntry()).toEqual({stage:'contest',ref:'SARI01'});
   expect(readPublicEntry('lp' as PublicStage)).toEqual({stage:'lp',ref:'RINA01'});
   rememberVerifiedMember();expect(hasMemberHint()).toBe(true);clearMemberHint();expect(hasMemberHint()).toBe(false);
   rememberStandaloneLaunch();expect(hasStandaloneLaunch()).toBe(true);clearStandaloneLaunch();expect(hasStandaloneLaunch()).toBe(false);
 });
});

describe('Installation invitation is exclusive to Member Area',()=>{
  it.each([['lp','/'],['lp','/rinabelajar'],['contest','/50juta'],['contest','/50juta/rinabelajar']] as const)('shows notification opt-in without an installation popup or implicit registration on %s %s',async(stage,path)=>{
    vi.clearAllMocks();
    const win={top:{},self:{},addEventListener:vi.fn()};win.top=win.self;
    const register=vi.fn(async()=>({}));
    const storage=new Map<string,string>();
    vi.stubGlobal('window',win);
    const note={textContent:''},button={hidden:false,disabled:false,textContent:'',classList:{toggle:vi.fn()},onclick:undefined},status={textContent:''};
    const card={className:'',isConnected:true,innerHTML:'',setAttribute:vi.fn(),querySelector:(sel:string)=>sel==='.ajDeviceNotice'?note:sel==='button'?button:status};
    const host={before:vi.fn()};
    vi.stubGlobal('document',{addEventListener:vi.fn(),createElement:vi.fn(()=>card)});
    vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{fn(0);return 1;});
    vi.stubGlobal('Notification',{permission:'default',requestPermission:vi.fn(async()=> 'denied')});
    vi.stubGlobal('navigator',{serviceWorker:{register}});
    vi.stubGlobal('location',url(path));
    vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)});
    mountPublicApplication(host as unknown as HTMLElement, stage);
    await Promise.resolve();await Promise.resolve();
    expect(host.before).toHaveBeenCalledWith(card);
    expect(card.className).toContain('ajVisitorPush');
    expect(push.requestPush).toHaveBeenCalledWith('visitor-status',{});
    expect(push.requestPush).not.toHaveBeenCalledWith('visitor-register',expect.anything());
    expect(button.textContent).toBe('Aktifkan notifikasi promosi');
    expect(install.mountMemberInstallNotice).not.toHaveBeenCalled();
    expect(install.initMemberInstall).toHaveBeenCalledOnce();
    expect(register).toHaveBeenCalledWith('/sw.js',{scope:'/',updateViaCache:'none'});
    expect(readPublicEntry()?.stage).toBe(stage);
  });
});

describe('Explicit member upgrade checkout',()=>{
  const origin='https://autojualan.biz.id';
  const android='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/132.0.0.0 Mobile Safari/537.36';
  const args={pending:false,standalone:true,userAgent:android,origin};
  it('requests Chrome on installed Android with a safe exact checkout fallback',()=>{
    const dest=upgradeDestination(args);
    expect(dest.target).toBe('_self');
    expect(dest.href).toContain('intent://autojualan.biz.id/?open-checkout=1#Intent;');
    expect(dest.href).toContain('package=com.android.chrome;');
    const fallback=decodeURIComponent(dest.href.match(/S\.browser_fallback_url=([^;]+)/)![1]);
    expect(fallback).toBe(origin+'/?open-checkout=1');
    expect(launch({url:new URL(fallback),access:'affiliate_only'})).toBeNull();
    expect(launch({url:new URL(fallback),access:'approved'})).toBeNull();
  });
  it('uses the exact LP form in iOS, desktop and normal browsers; keeps pending invoice in session',()=>{
    expect(upgradeDestination({...args,userAgent:'iPhone'})).toEqual({href:'/?open-checkout=1',target:'_blank'});
    expect(upgradeDestination({...args,userAgent:'Windows NT'})).toEqual({href:'/?open-checkout=1',target:'_blank'});
    expect(upgradeDestination({...args,standalone:false})).toEqual({href:'/?open-checkout=1',target:'_self'});
    expect(upgradeDestination({...args,pending:true})).toEqual({href:'/?resume-payment=1',target:'_self'});
    expect(upgradeDestination({...args,origin:'https://preview.vercel.app'})).toEqual({href:'/?open-checkout=1',target:'_blank'});
  });
});
