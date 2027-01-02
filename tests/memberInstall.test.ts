import {describe,it,expect,vi} from 'vitest';
import {askNativeInstall,installPlatform,installInvitationSupported,installButtonLabel,inAppBrowser,shouldOfferInstall,shouldShowInstallPopup} from '../src/area/install.ts';
describe('Member Area install invitation',()=>{
 it('always offers installation until installation is confirmed',()=>{
  expect(shouldOfferInstall({installed:false})).toBe(true);
  expect(shouldOfferInstall({installed:true})).toBe(false);
 });
 it('opens a large modal on every fresh visit until confirmed; never overlays a checkout dialog',()=>{
  expect(shouldShowInstallPopup({installed:false,dismissed:false,anotherDialogOpen:false})).toBe(true);
  expect(shouldShowInstallPopup({installed:true,dismissed:false,anotherDialogOpen:false})).toBe(false);
  expect(shouldShowInstallPopup({installed:false,dismissed:true,anotherDialogOpen:false})).toBe(false);
  expect(shouldShowInstallPopup({installed:false,dismissed:false,anotherDialogOpen:true})).toBe(false);
 });
 it('skips the installation popup on unsupported Firefox desktop but preserves supported paths',()=>{
  const linux='Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0';
  const mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 14.0; rv:150.0) Gecko/20100101 Firefox/150.0';
  const windows=(v:number)=>'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:'+v+'.0) Gecko/20100101 Firefox/'+v+'.0';
  expect(installInvitationSupported(linux,'Linux x86_64',0)).toBe(false);
  expect(installInvitationSupported(mac,'MacIntel',0)).toBe(false);
  expect(installInvitationSupported(windows(142),'Win32',0)).toBe(false);
  expect(installInvitationSupported(windows(143),'Win32',0)).toBe(true);
  expect(installInvitationSupported('Mozilla Android Firefox/150.0','Linux armv8l',5)).toBe(true);
  expect(installInvitationSupported('Mozilla iPhone Safari','iPhone',5)).toBe(true);
  expect(installInvitationSupported('Mozilla Linux Chrome/150.0','Linux x86_64',0)).toBe(true);
  expect(installInvitationSupported(linux,'Linux x86_64',0,true)).toBe(true);
  expect(shouldOfferInstall({installed:false,browserSupported:false})).toBe(false);
  expect(shouldShowInstallPopup({installed:false,dismissed:false,anotherDialogOpen:false,browserSupported:false})).toBe(false);
  expect(shouldShowInstallPopup({installed:false,dismissed:false,anotherDialogOpen:false,browserSupported:true})).toBe(true);
 });
 it('detects Android, iPhone, iPad desktop UA, and desktop',()=>{
  expect(installPlatform('Mozilla Android','Linux armv8l',5)).toBe('android');
  expect(installPlatform('Mozilla iPhone','iPhone',5)).toBe('ios');
  expect(installPlatform('Mozilla Macintosh','MacIntel',5)).toBe('ios');
  expect(installPlatform('Mozilla Macintosh','MacIntel',0)).toBe('desktop');
 });
 it('shows a clear manual button when no native install offer is available',()=>{
  expect(installButtonLabel(false,'android')).toBe('CARA INSTAL DI HP');
  expect(installButtonLabel(false,'ios')).toBe('CARA INSTAL DI HP');
  expect(installButtonLabel(false,'desktop')).toBe('CARA INSTAL');
  expect(installButtonLabel(true,'android')).toBe('INSTAL SEKARANG');
  expect(inAppBrowser('Mozilla Android Instagram')).toBe(true);
  expect(inAppBrowser('Mozilla (Linux; Android 10; wv) AppleWebKit Chrome')).toBe(true);
  expect(inAppBrowser('WhatsApp/2.26.1')).toBe(true);
  expect(inAppBrowser('Mozilla Android Chrome Mobile')).toBe(false);
 });
 it('recovers promptly when native prompt or userChoice never resolves',async()=>{
  vi.useFakeTimers();
  try {
   const event=Object.assign(new Event('beforeinstallprompt'),{prompt:()=>new Promise<void>(()=>{}),userChoice:new Promise<{outcome:'accepted'}>(()=>{})});
   const waiting=askNativeInstall(event,50);await vi.advanceTimersByTimeAsync(50);expect(await waiting).toBe('timeout');
   const event2=Object.assign(new Event('beforeinstallprompt'),{prompt:async()=>{},userChoice:new Promise<{outcome:'accepted'}>(()=>{})});
   const waiting2=askNativeInstall(event2,50);await vi.advanceTimersByTimeAsync(50);expect(await waiting2).toBe('timeout');
  }finally{vi.useRealTimers()}
 });
 it('uses the retained prompt only on explicit installation action',async()=>{
  const prompt=vi.fn(async()=>{});
  const event=Object.assign(new Event('beforeinstallprompt'),{prompt,userChoice:Promise.resolve({outcome:'accepted' as const})});
  expect(prompt).not.toHaveBeenCalled();
  expect(await askNativeInstall(event)).toBe('accepted');
  expect(prompt).toHaveBeenCalledTimes(1);
 });
 it('does not treat a declined native prompt as installed',async()=>{
  const event=Object.assign(new Event('beforeinstallprompt'),{prompt:async()=>{},userChoice:Promise.resolve({outcome:'dismissed' as const})});
  expect(await askNativeInstall(event)).toBe('dismissed');
 });
});
