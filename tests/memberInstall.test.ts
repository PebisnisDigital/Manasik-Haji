import {describe,it,expect,vi} from 'vitest';
import {askNativeInstall,installPlatform,shouldOfferInstall} from '../src/area/install.ts';
describe('Member Area install invitation',()=>{
 const base={installed:false,snoozedUntil:0,now:1000,nativeReady:false,mobile:true,fallbackReady:false};
 it('shows only when native prompt or mobile guidance is ready',()=>{
  expect(shouldOfferInstall(base)).toBe(false);
  expect(shouldOfferInstall({...base,nativeReady:true})).toBe(true);
  expect(shouldOfferInstall({...base,fallbackReady:true})).toBe(true);
  expect(shouldOfferInstall({...base,mobile:false,fallbackReady:true})).toBe(false);
 });
 it('never interrupts an installed or snoozed browser',()=>{
  expect(shouldOfferInstall({...base,nativeReady:true,installed:true})).toBe(false);
  expect(shouldOfferInstall({...base,nativeReady:true,snoozedUntil:2000})).toBe(false);
  expect(shouldOfferInstall({...base,nativeReady:true,snoozedUntil:1000})).toBe(true);
 });
 it('detects Android, iPhone, iPad desktop UA, and desktop',()=>{
  expect(installPlatform('Mozilla Android','Linux armv8l',5)).toBe('android');
  expect(installPlatform('Mozilla iPhone','iPhone',5)).toBe('ios');
  expect(installPlatform('Mozilla Macintosh','MacIntel',5)).toBe('ios');
  expect(installPlatform('Mozilla Macintosh','MacIntel',0)).toBe('desktop');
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
