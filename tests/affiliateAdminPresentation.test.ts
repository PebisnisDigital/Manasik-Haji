import {describe,it,expect} from 'vitest';
import {promotionLink,transactionStatus,rupiah,countLabel} from '../src/affiliateAdminPresentation.ts';
describe('Affiliate admin presentation',()=>{
 it('allows only canonical public promo links and never private tokens',()=>{
  expect(promotionLink('https://autojualan.biz.id/vini','sales')).toBe('https://autojualan.biz.id/vini');
  expect(promotionLink('https://autojualan.biz.id/?ref=HJ-ABCDEF012345','sales')).toBe('https://autojualan.biz.id/?ref=HJ-ABCDEF012345');
  expect(promotionLink('https://autojualan.biz.id/50juta/VINI','contest')).toBe('https://autojualan.biz.id/50juta/VINI');
  for(const value of ['https://autojualan.biz.id/member-area','https://autojualan.biz.id/akses-member.html?access=contest#token=abc','https://autojualan.biz.id/vini#token=abc','https://evil.example/vini','javascript:alert(1)','https://autojualan.biz.id/?ref=HJ-ABCDEF012345&ref=HJ-ABCDEF012345'])expect(promotionLink(value,'sales')).toBeNull();
  expect(promotionLink('https://autojualan.biz.id/50juta/VINI#token=abc','contest')).toBeNull();
 });
 it('labels actual stored status without treating potential commission as earned',()=>{
  expect(transactionStatus('approved').label).toBe('Lunas');expect(transactionStatus('reported').label).toBe('Menunggu verifikasi');expect(transactionStatus('pending').label).toBe('Belum bayar');expect(transactionStatus('other').label).toBe('Belum diketahui');
  expect(rupiah(0)).toBe('Rp0');expect(rupiah(null)).toBe('—');expect(rupiah(undefined)).toBe('—');expect(countLabel(0)).toBe('0');expect(countLabel(null)).toBe('—');
 });
});
