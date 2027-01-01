import {describe,it,expect,vi} from 'vitest';
import {askNativeInstall,installPlatform,installButtonLabel,inAppBrowser,shouldOfferInstall,shouldShowInstallPopup} from '../src/area/install.ts';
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
