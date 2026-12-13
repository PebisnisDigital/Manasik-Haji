import {afterEach,describe,expect,it,vi} from 'vitest';
import {bindTicket,captureTicketProgress,mergeStars,restoreTicketProgress,saveTicketProgress,syncTicketProgress,ticketKey,STAR_BASE,snapshotConfirmed,ticketSyncState} from '../src/ticketProgress.ts';
import {claimStar,readStars} from '../src/adventure/cityStars.ts';
import {loadNusukRoute} from '../src/adventure/nusukRoute.ts';
import {saveCharacterChoice} from '../src/frontSettings.ts';
class Memory{map=new Map<string,string>();get length(){return this.map.size;}key(i:number){return [...this.map.keys()][i]??null;}getItem(k:string){return this.map.get(k)??null;}setItem(k:string,v:string){this.map.set(k,v);}removeItem(k:string){this.map.delete(k);}}
const id='HJ-123456ABCDEF',other='HJ-FFFFFFFFFFFF';
const init=()=>{const data=new Memory();vi.stubGlobal('localStorage',data);vi.stubGlobal('sessionStorage',new Memory());vi.stubGlobal('location',{pathname:'/district.html',search:'?board=magic',href:'https://example.test/district.html?board=magic'});bindTicket(id,'QA','hajj');return data;};
afterEach(()=>vi.unstubAllGlobals());
describe('permanent member stars and two-device checkpoint recovery',()=>{
 it('keeps claimed stars independent of avatar and missing current checkpoint, without awarding new unfinished levels',()=>{const m=init();const k=ticketKey(STAR_BASE);m.setItem(k,'[1,2]');expect(saveCharacterChoice('female')).toBe(true);expect(readStars([{number:1,done:false},{number:2,done:false}])).toEqual([1,2]);expect(loadNusukRoute().chapters.slice(0,3).map(l=>l.done)).toEqual([true,true,false]);expect(claimStar([{number:3,done:false}],3).awarded).toBe(false);expect(m.getItem(k)).toBe('[1,2]');});
 it('merges only unique integer stars 1–12 and isolates member owners',()=>{const m=init();expect(mergeStars([1,2,2,13,'4'],[2,3,0])).toEqual([1,2,3]);m.setItem(ticketKey(STAR_BASE),'[1,2]');m.setItem(ticketKey(STAR_BASE,other),'[12]');restoreTicketProgress({[STAR_BASE]:'[2,3]'},true);expect(m.getItem(ticketKey(STAR_BASE))).toBe('[1,2,3]');expect(m.getItem(ticketKey(STAR_BASE,other))).toBe('[12]');bindTicket(other,'Other','hajj');expect(readStars([])).toEqual([12]);});
 it('restores server stars and same-rank stale records on a second device',async()=>{const m=init(),base='manasik-hajj-miqat-v1',old='{"version":1,"step":0}',newer='{"version":1,"step":1}';m.setItem(ticketKey(base),old);m.setItem(ticketKey(STAR_BASE),'[1]');const fetcher=vi.fn(async()=>Response.json({progress:{rank:14,snapshot:{[STAR_BASE]:'[1,2]',[base]:newer}}}));vi.stubGlobal('fetch',fetcher);await syncTicketProgress(()=>14);expect(fetcher).toHaveBeenCalledTimes(2);expect(m.getItem(ticketKey(base))).toBe(newer);expect(m.getItem(ticketKey(STAR_BASE))).toBe('[1,2]');});
 it('does not overwrite a newer local write after a delayed response',()=>{const m=init(),base='manasik-tawaf-quest-v1',before='{"version":1,"stage":1,"laps":1}',later='{"version":1,"stage":1,"laps":3}';m.setItem(ticketKey(base),before);const baseline=captureTicketProgress();m.setItem(ticketKey(base),later);restoreTicketProgress({[base]:before},true,id,baseline);expect(m.getItem(ticketKey(base))).toBe(later);});
 it('keeps unsynced local stars and rejects missing server confirmation',async()=>{const m=init();m.setItem(ticketKey(STAR_BASE),'[1,2]');vi.stubGlobal('fetch',vi.fn(async()=>Response.json({progress:{rank:14,snapshot:{[STAR_BASE]:'[1]'}}})));await expect(saveTicketProgress(28)).rejects.toThrow('Bintang belum dikonfirmasi');expect(m.getItem(ticketKey(STAR_BASE))).toBe('[1,2]');});
 it('captures additional ritual activities but excludes replay and other members',()=>{const m=init(),base='manasik-mina-camp-v1:run-a';m.setItem(ticketKey(base),'{"version":1,"beat":4}');m.setItem(ticketKey(base)+':replay:run-b','{"version":1,"beat":0}');m.setItem(ticketKey(base,other),'{"version":1,"beat":9}');expect(captureTicketProgress()).toEqual({[base]:'{"version":1,"beat":4}'});});
});

describe('confirmed save receipts and offline recovery',()=>{
 it('does not acknowledge a checkpoint changed while a request is in flight',async()=>{
  const m=init(),base='manasik-tawaf-quest-v1',before='{"version":1,"stage":1,"laps":1}',later='{"version":1,"stage":1,"laps":3}';
  m.setItem(ticketKey(base),before);
  let resolve!:(response:Response)=>void;
  vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(r=>{resolve=r;})));
  const saving=saveTicketProgress(13);
  m.setItem(ticketKey(base),later);
  resolve(Response.json({progress:{rank:13,snapshot:{[base]:before}}}));
  const receipt=await saving;
  expect(receipt).toEqual({[base]:before});expect(m.getItem(ticketKey(base))).toBe(later);
  expect(snapshotConfirmed(captureTicketProgress(),receipt!)).toBe(false);expect(ticketSyncState()).toBe('pending');
 });
 it('requires confirmation of every current checkpoint and retains merged stars',()=>{
  expect(snapshotConfirmed({[STAR_BASE]:'[1,2]',a:'x'},{[STAR_BASE]:'[1,2,3]',a:'x'})).toBe(true);
  expect(snapshotConfirmed({a:'new'},{a:'old'})).toBe(false);
  expect(snapshotConfirmed({a:'new'},{})).toBe(false);
 });
 it('preserves local records and reports pending when sync is unavailable, then retries successfully',async()=>{
  const m=init(),base='manasik-tawaf-quest-v1',raw='{"version":1,"stage":1,"laps":3}';m.setItem(ticketKey(base),raw);
  const fetcher=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(Response.json({progress:{rank:13,snapshot:{[base]:raw}}}));
  vi.stubGlobal('fetch',fetcher);
  await expect(syncTicketProgress(()=>13)).rejects.toThrow('offline');expect(ticketSyncState()).toBe('pending');expect(m.getItem(ticketKey(base))).toBe(raw);
  expect(await syncTicketProgress(()=>13)).toEqual({[base]:raw});expect(ticketSyncState()).toBe('saved');
 });
 it('rejects a response after changing member without restoring it into the other account',async()=>{
  const m=init(),base='manasik-tawaf-quest-v1',raw='{"version":1,"stage":1,"laps":3}';m.setItem(ticketKey(base),raw);
  let resolve!:(response:Response)=>void;vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(r=>{resolve=r;})));
  const saving=saveTicketProgress(13);bindTicket(other,'Other','hajj');
  resolve(Response.json({progress:{rank:13,snapshot:{[base]:raw}}}));
  await expect(saving).rejects.toThrow('Akun pemain berubah');expect(m.getItem(ticketKey(base,other))).toBeNull();
 });
 it('does not truncate or send an oversized keepalive payload',async()=>{
  const m=init();for(let i=0;i<12;i++)m.setItem(ticketKey('manasik-mina-camp-v1:run-'+i),JSON.stringify({version:1,note:'x'.repeat(5500)}));
  const f=vi.fn();vi.stubGlobal('fetch',f);
  await expect(saveTicketProgress(13,{keepalive:true})).rejects.toThrow('Cadangan terlalu besar');expect(f).not.toHaveBeenCalled();expect(Object.keys(captureTicketProgress())).toHaveLength(12);
 });
});
