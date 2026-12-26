import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cinemaEmbedURL,connectCinemaAudio} from '../src/cityCinemaAudio.ts';

test('official player: muted entry, explicit sound, volume, blocked autoplay, zero, exit and stale callback',async()=>{
 const calls=[];let events,instance,frame,muted=true;
 class Mock{
  constructor(f,o){frame=f;events=o.events;instance=this;}
  getIframe(){return frame;}
  setVolume(n){calls.push(['volume',n]);}
  mute(){muted=true;calls.push(['mute']);}
  unMute(){muted=false;calls.push(['unmute']);}
  isMuted(){return muted;}
  playVideo(){calls.push(['play']);}
  stopVideo(){calls.push(['stop']);}
  destroy(){calls.push(['destroy']);}
 }
 const oldWindow=globalThis.window;globalThis.window={YT:{Player:Mock}};
 try{
  const iframe={src:cinemaEmbedURL('https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0','https://example.com')};
  const url=new URL(iframe.src);assert.equal(url.searchParams.get('origin'),'https://example.com');assert.equal(url.searchParams.get('enablejsapi'),'1');assert.equal(url.searchParams.get('mute'),'1');assert.throws(()=>cinemaEmbedURL('https://hostile.invalid/embed/abcdefghijk','https://example.com'));
  const button={dataset:{},setAttribute(){}};
  const audio=connectCinemaAudio(iframe,button,{volume:70});await Promise.resolve();
  events.onReady({target:instance});assert.deepEqual(calls,[['volume',70],['mute'],['play']]);assert.equal(button.textContent,'Aktifkan suara');
  button.onclick();assert.deepEqual(calls.slice(-3),[['volume',70],['unmute'],['play']]);
  audio.setVolume(25);assert.deepEqual(calls.slice(-2),[['volume',25],['unmute']]);
  events.onAutoplayBlocked({target:instance});assert.deepEqual(calls.slice(-2),[['mute'],['play']]);assert.equal(button.textContent,'Aktifkan suara');
  audio.setVolume(0);assert.deepEqual(calls.slice(-2),[['volume',0],['mute']]);
  audio.dispose();assert.deepEqual(calls.slice(-2),[['stop'],['destroy']]);
  const n=calls.length;events.onReady({target:instance});audio.setVolume(90);assert.equal(calls.length,n);
 }finally{globalThis.window=oldWindow;}
});
