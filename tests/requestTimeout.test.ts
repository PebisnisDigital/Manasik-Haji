import {afterEach,describe,expect,it,vi} from 'vitest';
import {timeoutSignal} from '../src/requestTimeout.ts';
const original = Object.getOwnPropertyDescriptor(AbortSignal,'timeout');
afterEach(()=>{vi.useRealTimers();if(original)Object.defineProperty(AbortSignal,'timeout',original);else Reflect.deleteProperty(AbortSignal,'timeout');});
describe('request timeout compatibility',()=>{
 it('uses native support if present',()=>{const controller=new AbortController();const native=vi.fn(()=>controller.signal);Object.defineProperty(AbortSignal,'timeout',{configurable:true,value:native});expect(timeoutSignal(8000)).toBe(controller.signal);expect(native).toHaveBeenCalledWith(8000);});
 it('cancels at deadline without the modern browser API',()=>{vi.useFakeTimers();Object.defineProperty(AbortSignal,'timeout',{configurable:true,value:undefined});const signal=timeoutSignal(8000);expect(signal.aborted).toBe(false);vi.advanceTimersByTime(7999);expect(signal.aborted).toBe(false);vi.advanceTimersByTime(1);expect(signal.aborted).toBe(true);});
 it('creates independent signals so retry still works',()=>{vi.useFakeTimers();Object.defineProperty(AbortSignal,'timeout',{configurable:true,value:undefined});const first=timeoutSignal(20);vi.advanceTimersByTime(20);const second=timeoutSignal(20);expect(first.aborted).toBe(true);expect(second.aborted).toBe(false);vi.advanceTimersByTime(20);expect(second.aborted).toBe(true);});
});
