import {playerKey} from '../playerCloud.ts';
import {ticketOwner,ticketKey,uniqueStars,STAR_BASE} from '../ticketProgress.ts';
import {isExampleMode} from './exampleAccess.ts';
export type Completion={number:number;done:boolean};
export function validStars(raw:unknown,levels:readonly Completion[]):number[]{
 if(!Array.isArray(raw))return [];
 return [...new Set(raw.filter((n):n is number=>Number.isInteger(n)&&levels.some(l=>l.number===n&&l.done)))].sort((a,b)=>a-b);
}
export function awardStar(raw:unknown,levels:readonly Completion[],number:number){
 const current=validStars(raw,levels);
 if(!levels.some(l=>l.number===number&&l.done)||current.includes(number))return {stars:current,awarded:false};
 return {stars:[...current,number].sort((a,b)=>a-b),awarded:true};
}
const key=()=>playerKey('manasik-city-stars-v1');
/** A claimed member star is a durable achievement, not a view of the current avatar's checkpoint. */
export function readAwardedStars(){try{const id=ticketOwner();return id&&!isExampleMode()?uniqueStars(JSON.parse(localStorage.getItem(ticketKey(STAR_BASE,id))??'[]')):[];}catch{return [];}}
export function readStars(levels:readonly Completion[]){try{return ticketOwner()&&!isExampleMode()?readAwardedStars():validStars(JSON.parse(localStorage.getItem(key())??'[]'),levels);}catch{return [];}}
export function claimStar(levels:readonly Completion[],number:number){
 const current=readStars(levels);const result=ticketOwner()&&!isExampleMode()?{stars:current.includes(number)||!levels.some(l=>l.number===number&&l.done)?current:uniqueStars([...current,number]),awarded:!current.includes(number)&&number>=1&&number<=12&&levels.some(l=>l.number===number&&l.done)}:awardStar(current,levels,number);if(!result.awarded)return {...result,stored:result.stars.includes(number)};try{localStorage.setItem(key(),JSON.stringify(result.stars));return {...result,stored:true};}catch{return {stars:readStars(levels),awarded:false,stored:false};}}
