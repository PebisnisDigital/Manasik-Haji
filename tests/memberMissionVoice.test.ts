import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMissionVoice} from '../src/memberMissionVoice.ts';

function mockVoiceEnvironment(voices:{lang:string;localService:boolean}[]=[]){
 const doc=Object.assign(new EventTarget(),{hidden:false});
 const memory=new Map<string,string>();
 const engine={getVoices:vi.fn(()=>voices),speak:vi.fn(),cancel:vi.fn()};
 class Utterance{
  voice:unknown;lang='';rate=0;pitch=0;volume=0;onend:null|(()=>void)=null;onerror:null|(()=>void)=null;
  constructor(public text:string){}
 }
 const win=Object.assign(new EventTarget(),{
  speechSynthesis:engine,SpeechSynthesisUtterance:Utterance,
  navigator:{userActivation:{isActive:false}},
  localStorage:{getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>memory.set(key,value)}
 });
 vi.stubGlobal('window',win);vi.stubGlobal('document',doc);
 return {doc,win,memory,engine};
}
const idVoice={lang:'id-ID',localService:true};
afterEach(()=>vi.unstubAllGlobals());

describe('member mission voice',()=>{
 it('requires a genuine user gesture, not synthetic events or page load',()=>{
  const {engine,doc,win}=mockVoiceEnvironment([idVoice]);const voice=createMissionVoice();
  expect(voice.available()).toBe(true);voice.speak('Mulai misi');expect(engine.speak).not.toHaveBeenCalled();
  doc.dispatchEvent(new Event('click'));voice.speak('Mulai misi');expect(engine.speak).not.toHaveBeenCalled();
  win.navigator.userActivation.isActive=true;voice.speak('Mulai misi');
  expect(engine.speak).toHaveBeenCalledTimes(1);expect(engine.speak.mock.calls[0]?.[0]).toMatchObject({text:'Mulai misi',lang:'id-ID',voice:idVoice});
  win.navigator.userActivation.isActive=false;voice.speak('Lanjutkan misi');expect(engine.speak).toHaveBeenCalledTimes(2);
  voice.destroy();
 });
 it('does not accept remote Indonesian or local foreign voices',()=>{
  const {engine,win}=mockVoiceEnvironment([{lang:'id-ID',localService:false},{lang:'en-US',localService:true}]);
  win.navigator.userActivation.isActive=true;const voice=createMissionVoice();
  expect(voice.available()).toBe(false);voice.speak('Ayo!');expect(engine.speak).not.toHaveBeenCalled();voice.destroy();
 });
 it('selects local Indonesian even when other voices come before it',()=>{
  const {engine,win}=mockVoiceEnvironment([{lang:'en-US',localService:true},{lang:'id-ID',localService:false},idVoice]);
  win.navigator.userActivation.isActive=true;const voice=createMissionVoice();
  voice.speak(' Ayo! ');expect(engine.speak.mock.calls[0]?.[0]).toMatchObject({text:'Ayo!',voice:idVoice});voice.destroy();
 });
 it('cancels previous speech on replay and stops while hidden',()=>{
  const {engine,win,doc}=mockVoiceEnvironment([idVoice]);win.navigator.userActivation.isActive=true;
  const voice=createMissionVoice();voice.speak('Misi satu');voice.speak('Misi dua');
  expect(engine.cancel).toHaveBeenCalledTimes(1);expect(engine.speak).toHaveBeenCalledTimes(2);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));expect(engine.cancel).toHaveBeenCalledTimes(2);
  voice.speak('Misi tiga');doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  expect(engine.speak).toHaveBeenCalledTimes(2);
  voice.destroy();
 });
 it('persists mute across instances; muting stops pending narration',()=>{
  const {engine,win}=mockVoiceEnvironment([idVoice]);win.navigator.userActivation.isActive=true;
  const voice=createMissionVoice();voice.speak('Mulai');expect(voice.toggle()).toBe(false);
  expect(engine.cancel).toHaveBeenCalledTimes(1);voice.speak('Diam');expect(engine.speak).toHaveBeenCalledTimes(1);
  voice.destroy();const restored=createMissionVoice();expect(restored.isOn()).toBe(false);restored.speak('Diam lagi');expect(engine.speak).toHaveBeenCalledTimes(1);
  expect(restored.toggle()).toBe(true);restored.speak('Lanjut');expect(engine.speak).toHaveBeenCalledTimes(2);restored.destroy();
 });
 it('handles missing browser speech support and destroyed instances harmlessly',()=>{
  const {engine,win}=mockVoiceEnvironment();Object.defineProperty(win,'SpeechSynthesisUtterance',{value:undefined});win.navigator.userActivation.isActive=true;
  const voice=createMissionVoice();expect(voice.available()).toBe(false);expect(()=>voice.speak('Halo')).not.toThrow();voice.destroy();
  expect(voice.toggle()).toBe(false);voice.speak('Halo');expect(engine.speak).not.toHaveBeenCalled();
 });
 it('stops on pagehide and a completed utterance clears ownership',()=>{
  const {engine,win}=mockVoiceEnvironment([idVoice]);win.navigator.userActivation.isActive=true;const voice=createMissionVoice();
  voice.speak('Satu');const utterance=engine.speak.mock.calls[0]?.[0] as {onend:()=>void};utterance.onend();voice.stop();
  expect(engine.cancel).not.toHaveBeenCalled();
  voice.speak('Dua');win.dispatchEvent(new Event('pagehide'));expect(engine.cancel).toHaveBeenCalledTimes(1);voice.destroy();
 });
});
