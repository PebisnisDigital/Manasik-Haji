import { parse, serialize } from 'parse5';

const HT = 'http://www.w3.org/1999/xhtml';
const groups = new Set(['article','aside','b','br','button','caption','dd','details','div','dl','dt','em','figcaption','figure','footer','h1','h2','h3','h4','h5','h6','header','hr','i','img','input','label','li','main','ol','p','picture','section','small','span','strong','summary','table','tbody','td','th','thead','tr','u','ul','a']);
const dropped = new Set(['script','style','link','meta','base','iframe','frame','object','embed','form','template','svg','math','noscript','video','audio']);
const uri = /^(?:\.\/|\/)(?:lp2-media|lp3-media|jualagi-assets)\/[a-zA-Z0-9_./%-]+(?:\?[-\w=.&]+)?$/;
const flatSrc = /^data:image\/(?:svg\+xml|webp|png|jpe?g|gif)[;,]/i;
const uiData = /^(?:data-hajji-checkout|data-aj-retired-step|data-aj-demo-play|data-aj-gallery-dir|data-aj-[a-z0-9-]+|data-hajji-square-photo|data-offer-deadline|data-count-unit)$/;
const standard = /^(?:id|class|style|role|tabindex|title|alt|width|height|loading|decoding|hidden|open|for|type|value|name|checked|disabled|aria-[a-z0-9-]+)$/;
const byId = (n,id) => n.attrs?.some(a=>a.name==='id' && a.value===id);
const byClass = (n,cl) => n.attrs?.some(a=>a.name==='class'&&a.value.split(/\s+/).includes(cl));
const find = (n,fn) => fn(n)?n:(n.childNodes??[]).map(x=>find(x,fn)).find(Boolean);
const all = (n,fn,out=[]) => {if(fn(n))out.push(n);for(const c of n.childNodes??[])all(c,fn,out);return out;};
const get = (n,key) => n.attrs?.find(a=>a.name===key)?.value;
const allowedImage = value => flatSrc.test(value)||uri.test(value)&&!value.includes('..')&&!/%2e|%2f|%5c/i.test(value);

function cleanChildren(n) {
  const contents=[];
  for(const c of n.childNodes??[]){
    if(c.nodeName==='#text'){contents.push(c);continue;}
    if(!c.tagName||c.namespaceURI!==HT||dropped.has(c.tagName))continue;
    if(byClass(c,'cvt-1568371626-layer-container')||byClass(c,'whatsapp-popup')||byClass(c,'whatsapp-container'))continue;
    if(c.tagName==='input' && (get(c,'type')!=='radio'||!/^aj-demo-[0-2]$/.test(get(c,'id')??'')))continue;
    cleanChildren(c);
    if(!groups.has(c.tagName)){contents.push(...c.childNodes??[]);continue;}
    const img=c.tagName==='img';
    const src=img ? [get(c,'data-src'),get(c,'src')].find(x=>x&&allowedImage(x)) : '';
    c.attrs=c.attrs.filter(a=>!a.namespace&&(standard.test(a.name)||uiData.test(a.name)||a.name==='href'&&c.tagName==='a'&&/^#[a-zA-Z][\w-]*$/.test(a.value)));
    if(c.tagName==='button') {
      c.attrs=c.attrs.filter(a=>a.name!=='type');
      c.attrs.push({name:'type',value:'button'});
    }
    if(img&&src)c.attrs.push({name:'src',value:src});
    const classes=c.attrs.find(a=>a.name==='class');
    if(classes&&byClass(c,'lazy-bg')&&!byClass(c,'lazy-bg-loaded'))classes.value+=' lazy-bg-loaded';
    contents.push(c);
  }
  n.childNodes=contents;
}
const replaceSlot = (html,name,insert) => {
  const a='<!-- AJ_NATIVE_'+name+'_START -->',b='<!-- AJ_NATIVE_'+name+'_END -->';
  if(html.split(a).length!==2||html.split(b).length!==2||html.indexOf(b)<html.indexOf(a))throw Error('Missing native home slot: '+name);
  return html.slice(0,html.indexOf(a)+a.length)+'\n'+insert+'\n'+html.slice(html.indexOf(b));
};

// Static markup and CSS may be reused. Never promote the old sandbox's scripts,
// event handlers, frames, forms, overlays or external navigation into this page.
export function renderDirectHome(reference, shell) {
  const doc=parse(reference);
  const body=find(doc,n=>n.tagName==='body');
  const desktop=find(body,n=>byClass(n,'page-section')&&byClass(n,'main-page'));
  const hero=find(body,n=>byId(n,'hajji-brand-hero')),faq=find(body,n=>byId(n,'faq'));
  if(!desktop||!hero||!faq)throw Error('Missing AUTOJUALAN layout blocks');
  const bg=find(body,n=>byClass(n,'cvt-1568371626-main-page-background'));
  const sheets=all(doc,n=>n.tagName==='style').map(n=>'<style'+(n.attrs?.some(a=>a.name==='id'&&/^[a-z0-9-]+$/.test(a.value))?' id="'+get(n,'id')+'"':'')+'>'+serialize(n)+'</style>').join('\n');
  const css='<style id="aj-direct-home-style">html{overflow-y:auto!important}body{min-height:100vh;margin:0}.aj-direct-home #checkout{max-height:calc(100dvh - 2rem);overflow:auto}.aj-direct-home .cvt-1568371626-main-page-background{pointer-events:none}.aj-direct-home #hajji-brand-hero{isolation:isolate}</style>';
  const n={childNodes:[...(bg?[bg]:[]),hero,desktop,faq]};
  cleanChildren(n);
  const content=serialize(n);
  const ids=['hajji-brand-hero','hajji-brand-heading','aj-game-bonus','aj-contents-heading','faq'];
  for(const id of ids)if(all(n,x=>byId(x,id)).length!==1)throw Error('Invalid native landing block: '+id);
  if(all(n,x=>byId(x,'checkout')).length||all(n,x=>byId(x,'autojualan-checkout-trigger')).length)throw Error('Duplicate checkout content');
  if(all(n,x=>get(x,'data-hajji-checkout')==='1').length!==4||all(n,x=>byClass(x,'aj-ai-class')).length<8)throw Error('Missing classes or checkout links');
  return replaceSlot(replaceSlot(shell,'STYLES',sheets+css),'CONTENT',content);
}

