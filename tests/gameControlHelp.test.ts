import {describe,expect,it} from 'vitest';
import {CONTROL_HELP,helpStep,promptPlacement} from '../src/gameControlHelp.ts';
import {movementFactor,cameraFactor} from '../src/comfortModel.ts';

describe('accessible gameplay guidance',()=>{
 it('offers five distinct control lessons with touch and keyboard descriptions',()=>{
  expect(CONTROL_HELP).toHaveLength(5);expect(new Set(CONTROL_HELP.map(s=>s.title)).size).toBe(5);
  expect(CONTROL_HELP.every(s=>s.touch.length>10&&s.keyboard.length>10)).toBe(true);
 });
 it('keeps the guide index in bounds and safely handles invalid indices',()=>{
  expect(helpStep(0,-1)).toBe(0);expect(helpStep(4,1)).toBe(4);expect(helpStep(1,1)).toBe(2);expect(helpStep(NaN)).toBe(0);
 });
 it('pins an existing nearby action when the object leaves the camera view',()=>{
  expect(promptPlacement(true,true)).toBe('anchored');expect(promptPlacement(true,false)).toBe('pinned');
  expect(promptPlacement(false,true)).toBe('pinned');expect(promptPlacement(true,true,true)).toBe('pinned');
 });
 it('keeps standard movement unchanged and slows comfort controls',()=>{
  expect(movementFactor('standard')).toBe(1);expect(cameraFactor('standard')).toBe(1);
  expect(movementFactor('comfort')).toBe(.72);expect(cameraFactor('comfort')).toBe(.65);
 });
});
