import {describe,it,expect} from 'vitest';import {personalCode,missingCodes,codeSetupBlocked} from '../src/autoCodeSetup.ts';
describe('AUTOJUALAN inline code setup',()=>{
 it('requires personal code rather than default ID',()=>{expect(personalCode('BUNDA25')).toBe(true);for(const code of ['HJ-123456','AB','BAD CODE','<script>'])expect(personalCode(code)).toBe(false);});
 it('does not overwrite an already saved code when coupon is missing',()=>{expect(missingCodes({code_ready:true,coupon_ready:false,parent_ready:false})).toEqual({affiliate:false,coupon:true});});
 it('requires active parent coupon even when both codes exist',()=>{expect(missingCodes({code_ready:true,coupon_ready:true,parent_ready:false})).toEqual({affiliate:false,coupon:true});});
 it('honors publication lock and individual cooldowns',()=>{const now=Date.parse('2026-12-01T00:00:00Z');expect(codeSetupBlocked({codes_locked:true},now)).toBe(true);expect(codeSetupBlocked({code_ready:true,coupon_ready:false,code_edit_after:'2026-12-31T00:00:00Z'},now)).toBe(false);expect(codeSetupBlocked({coupon_ready:false,coupon_edit_after:'2026-12-31T00:00:00Z'},now)).toBe(true);});
});
