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
const motionStructureStyles = "<style id=\"aj-motion-landing-style\">\n@font-face{font-family:Raleway;src:url(\"./jualagi-assets/webfonts/aj-raleway-normal.woff2\") format(\"woff2\");font-weight:200 900;font-display:swap}\n@font-face{font-family:Nunito;src:url(\"./jualagi-assets/webfonts/aj-nunito-normal.woff2\") format(\"woff2\");font-weight:200 900;font-display:swap}\nbody.aj-direct-home{margin:0;min-height:100vh}\n.aj-direct-home #checkout{max-height:calc(100dvh - 2rem);overflow:auto}\n.mp-landing{--mp-ink:#18160e;--mp-paper:#fffdf7;--mp-yellow:#ffde59;--mp-line:#dcd5c6;--mp-cream:#f7f2e7;--mp-muted:#5d5548;--aj-heading-font:Raleway,system-ui,sans-serif;--aj-body-font:Nunito,system-ui,sans-serif;background:var(--mp-paper);color:var(--mp-ink);font-family:var(--aj-body-font);color-scheme:light}\n.mp-landing :is(h1,h2,h3,h4,.mp-logo,.mp-button){font-family:var(--aj-heading-font)}\n.mp-landing :is(h1,h2){letter-spacing:-.055em;font-weight:900;text-wrap:balance}\n.mp-landing h2{font-size:clamp(2rem,4.9vw,4.25rem);line-height:1.06;margin:0}\n.mp-landing h2 em{font-style:normal;color:inherit;background:linear-gradient(transparent 72%,var(--mp-yellow) 0);padding-inline:.02em}\n.mp-landing :focus-visible{outline:3px solid #745506;outline-offset:3px}\n.mp-landing [id]{scroll-margin-top:calc(96px + env(safe-area-inset-top,0px))}\n.mp-wrap{width:min(1120px,calc(100% - 2 * clamp(16px,4vw,40px)));margin-inline:auto}\n.mp-nav{display:flex;justify-content:space-between;align-items:center;gap:18px;min-height:72px;border-bottom:1px solid var(--mp-line)}\n.mp-logo{display:inline-flex;align-items:center;gap:8px;font-weight:900;text-decoration:none;letter-spacing:-.055em;font-size:clamp(16px,2.9vw,21px)}\n.mp-logo>span:first-child{width:29px;aspect-ratio:1;display:grid;place-items:center;border-radius:8px;background:var(--mp-yellow);border:1px solid var(--mp-ink);font-size:16px}\n.mp-period{margin-left:-8px;color:#886005}\n.mp-nav-links{display:flex;gap:clamp(12px,2.6vw,34px)}\n.mp-nav-links a,.mp-nav-cta{font-size:.91rem;font-weight:800;text-decoration:none}\n.mp-nav-links a:hover,.mp-link:hover,.mp-footer a:hover{text-decoration:underline}\n.mp-nav-cta{cursor:pointer;color:#18160e;line-height:1.25;padding:8px 12px;border:1px solid var(--mp-ink);border-radius:7px;white-space:nowrap}\n.mp-nav-cta:hover{background:var(--mp-yellow)}\n.mp-hero{text-align:center;padding-block:clamp(44px,7vw,104px) clamp(30px,5vw,62px);display:grid;justify-items:center;gap:clamp(20px,3.4vw,38px)}\n.mp-hero-copy{display:grid;justify-items:center;gap:clamp(12px,1.7vw,21px)}\n.mp-label{width:fit-content;max-width:100%;font-size:.73rem;letter-spacing:.16em;font-weight:900;text-transform:uppercase;color:#5e4a14}\n.mp-hero .mp-label{border:1px solid #decf9c;border-radius:999px;padding:5px 11px;background:#fff6d4}\n.mp-hero .mp-label span{display:inline-block;width:7px;height:7px;background:#77580d;border-radius:50%;margin-right:4px;vertical-align:.11em}\n.mp-hero h1{font-size:clamp(2.18rem,6.3vw,5.65rem);max-width:1000px;line-height:.99;margin:0}\n.mp-hero h1 em{font-style:normal;color:inherit;display:inline;background:linear-gradient(transparent 74%,var(--mp-yellow) 0);box-decoration-break:clone;-webkit-box-decoration-break:clone}\n.mp-lead{max-width:60ch;color:#4c4537;font-size:clamp(1.02rem,1.6vw,1.23rem);text-wrap:pretty}\n.mp-fine{font-size:.83rem;color:var(--mp-muted)}\n.mp-actions{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:12px 20px}\n.mp-button{display:inline-flex;justify-content:center;align-items:center;gap:1em;max-width:100%;min-height:49px;padding:10px 18px;border:1.5px solid #18160e;border-radius:8px;background:var(--mp-yellow);color:#18160e;box-shadow:3px 4px 0 #18160e;cursor:pointer;font-size:1rem;font-weight:900;text-align:center}\n.mp-button:hover{background:#ffe888;box-shadow:1px 2px 0 #18160e}\n.mp-button span{font-family:system-ui,sans-serif}\n.mp-link{font-weight:850;font-size:.94rem}\n.mp-demo-frame{min-width:0;width:min(100%,860px);overflow:hidden;background:#1a1815;border:1.5px solid #1a1815;border-radius:15px;box-shadow:7px 8px 0 #f0d255;text-align:left;color:#fff}\n.mp-window{display:flex;gap:5px;align-items:center;padding:9px 13px;background:#f4eddf;color:#332b18;font-size:.68rem;font-weight:900;letter-spacing:.13em}\n.mp-window i{width:6px;height:6px;background:#a08f62;border-radius:50%;flex:none}.mp-window span{margin-left:7px}\n.mp-demo-frame .aj-motion-demo{position:relative;min-width:0;padding:clamp(10px,2vw,22px);color:#fff}\n.aj-motion-demo input[type=radio]{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}\n.aj-demo-head{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;min-height:33px}\n.aj-demo-head p{color:#ffde59;font-size:clamp(.69rem,2.4vw,.84rem);font-weight:900;letter-spacing:.09em}\n.aj-demo-head button{background:#2c261c;color:#ffedaa;border:1px solid #77663d;border-radius:5px;min-height:34px;padding:4px 8px;cursor:pointer;font-size:.8rem}\n.aj-demo-stage{margin:0;background:#26221a;border:1px solid #463b28;border-radius:8px;overflow:hidden}\n.aj-demo-scene{display:none;align-items:center;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:clamp(6px,2vw,18px);padding:clamp(6px,1.3vw,13px);margin:0}\n.aj-demo-screen{aspect-ratio:16/9;background:#111;overflow:hidden;border-radius:6px}\n.aj-demo-screen img{width:100%;height:100%;object-fit:contain}\n.aj-demo-scene figcaption{display:grid;gap:5px;line-height:1.25;min-width:0;font-size:clamp(.68rem,2.1vw,1rem)}\n.aj-demo-scene figcaption strong{font-size:clamp(.88rem,2.7vw,1.52rem);color:#ffde59}\n.aj-demo-controls{display:grid;gap:5px;margin-top:8px;grid-template-columns:repeat(3,minmax(0,1fr))}\n.aj-demo-controls label{cursor:pointer;display:grid;align-content:center;text-align:center;border:1px solid #6a5d41;border-radius:5px;padding:3px;min-height:42px;font-size:clamp(.66rem,2vw,.83rem);line-height:1.16;font-weight:800}\n.aj-demo-controls label span{display:none}\n#aj-demo-0:checked~.aj-demo-stage .aj-demo-scene-0,#aj-demo-1:checked~.aj-demo-stage .aj-demo-scene-1,#aj-demo-2:checked~.aj-demo-stage .aj-demo-scene-2{display:grid}\n#aj-demo-0:checked~.aj-demo-controls [for=aj-demo-0],#aj-demo-1:checked~.aj-demo-controls [for=aj-demo-1],#aj-demo-2:checked~.aj-demo-controls [for=aj-demo-2]{background:#ffde59;color:#18160e;border-color:#ffde59}\n#aj-demo-0:focus-visible~.aj-demo-controls [for=aj-demo-0],#aj-demo-1:focus-visible~.aj-demo-controls [for=aj-demo-1],#aj-demo-2:focus-visible~.aj-demo-controls [for=aj-demo-2]{outline:2px solid #fff;outline-offset:2px}\n@media(prefers-reduced-motion:no-preference){.aj-motion-demo .aj-demo-scene{animation:mp-fade .32s ease-out both}@keyframes mp-fade{from{opacity:.55;transform:translateY(4px)}to{opacity:1;transform:none}}}\n.mp-badges{display:flex;flex-wrap:wrap;justify-content:center;list-style:none;padding:0;gap:7px 10px}\n.mp-badges li{font-size:.81rem;font-weight:800;border-radius:999px;padding:4px 10px;border:1px solid var(--mp-line);background:#fff9e6}\n.mp-band{padding-block:clamp(40px,7vw,90px);border-top:1px solid var(--mp-line)}\n.mp-cream{background:var(--mp-cream)}\n.mp-section-head{display:grid;gap:11px;margin-bottom:clamp(20px,4.4vw,44px);max-width:830px}\n.mp-section-head>p:not(.mp-label){font-size:clamp(.99rem,1.6vw,1.18rem);color:var(--mp-muted);max-width:60ch}\n.mp-gallery,.mp-feature-grid,.mp-steps,.aj-bonus-grid,.mp-course-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(10px,2.1vw,22px)}\n.mp-shot,.mp-feature,.mp-package,.aj-bonus-cards>li,.aj-ai-class,.aj-ebook-grid li{overflow:hidden;border:1px solid #c9bdab;border-radius:12px;background:#fffdf7}\n.mp-shot img,.aj-bonus-cards img,.aj-ai-class img{width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:#201e1a}\n.mp-shot img{object-fit:contain}\n.mp-shot figcaption{display:flex;gap:12px;align-items:baseline;padding:13px}\n.mp-shot small,.mp-number{font-weight:900;color:#715619;font-size:.77rem}\n.mp-shot p,.mp-feature p,.mp-steps p,.aj-ai-class-copy p,.aj-bonus-card-copy p{color:var(--mp-muted);font-size:.93rem;line-height:1.47}\n.mp-feature{padding:clamp(15px,2.7vw,27px);display:grid;gap:8px;align-content:start}\n.mp-feature h3,.mp-steps h3,.mp-package h3{font-size:clamp(1.18rem,2.6vw,1.65rem);font-weight:900;line-height:1.13}\n.mp-yellow{background:var(--mp-yellow);border-color:#ac8d2b}\n.mp-compare{margin-top:24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}\n.mp-compare p{padding:14px 16px;border-left:3px solid #b21b43;background:#fff2ee;font-size:.94rem}\n.mp-compare p+ p{background:#fff4c7;border-color:#ba900c}\n.mp-compare strong{display:block;margin-bottom:4px}.mp-red{color:#9e143d}\n.mp-ink{background:#201e19;color:#fffaf0}\n.mp-ink .mp-label,.mp-ink .mp-steps span{color:#ffde59}\n.mp-ink .mp-section-head>p:not(.mp-label),.mp-steps p{color:#e8dfcd}\n.mp-steps{padding:0;list-style:none;margin-bottom:24px}\n.mp-steps>li{padding:clamp(13px,2.6vw,24px);background:#29251c;border:1px solid #6b5b37;border-radius:10px;display:grid;align-content:start;gap:8px}\n.mp-steps span{font-weight:900;font-size:.76rem}\n.mp-ink .mp-actions{justify-content:flex-start}\n.mp-package{display:grid;grid-template-columns:1fr 1fr;align-items:center;padding:clamp(14px,3.6vw,31px);gap:clamp(14px,3.8vw,42px);box-shadow:4px 5px 0 #dcc578;border-color:#bfa55f}\n.mp-package img{width:100%;height:auto;max-height:480px;object-fit:contain;border-radius:8px;background:white}\n.mp-package>div{display:grid;justify-items:start;gap:16px}\n.mp-package ul{display:grid;gap:5px;padding-left:19px;color:#423927;font-weight:750}\n.mp-package p{font-size:.91rem;color:var(--mp-muted)}\n.mp-game{background:#fff7d6}\n#aj-game-bonus header,.aj-ebook-bonus h2,.aj-faq header{margin-bottom:22px}\n#aj-game-bonus header p:not(.aj-bonus-kicker){max-width:65ch;margin-top:10px;color:var(--mp-muted)}\n.aj-bonus-kicker,.aj-ai-class-kicker,.aj-faq header p{font-weight:900;text-transform:uppercase;letter-spacing:.1em;font-size:.74rem;color:#715719;margin-bottom:8px}\n.aj-bonus-group+ .aj-bonus-group{margin-top:25px}\n.aj-bonus-row{margin-bottom:10px}\n.aj-bonus-row h3{font-size:clamp(1.1rem,2.4vw,1.5rem);font-weight:900}\n.aj-bonus-cards{padding:0;list-style:none}\n.aj-bonus-cards figure{margin:0;position:relative}\n.aj-bonus-cards figcaption{position:absolute;left:6px;top:6px;font-size:.72rem;font-weight:900;background:#ffde59;border-radius:5px;padding:2px 6px}\n.aj-bonus-card-copy,.aj-ai-class-copy{padding:12px}\n.aj-bonus-card-copy h4,.aj-ai-class-copy h3{margin:0 0 5px;font-size:clamp(.98rem,2.2vw,1.23rem);font-weight:900;line-height:1.15}\n.aj-bonus-points{margin:7px 0 0;padding-left:15px;font-size:.85rem;line-height:1.4;color:#504633}\n.aj-bonus-note{margin-top:15px;color:#5d5548;font-size:.88rem}\n.mp-course-list .aj-ai-class-copy .aj-ai-class-kicker{margin-bottom:6px;color:#715719;font-size:.72rem}\n.aj-ai-class-copy p+ p{margin-top:5px}\n.aj-ebook-grid{padding:0;list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-width:700px;gap:clamp(8px,2vw,18px)}\n.aj-ebook-grid img{width:100%;height:auto}\n.aj-faq-inner{max-width:840px}\n.aj-faq details{background:#fffdf7;border:1px solid #d0c5b2;border-radius:8px;margin-top:8px}\n.aj-faq summary{padding:11px 14px;cursor:pointer;font-weight:900}\n.aj-faq details p{padding:0 14px 14px;color:var(--mp-muted)}\n.mp-last{text-align:center;background:var(--mp-yellow)}\n.mp-last h2 em{background:none}\n.mp-last p:not(.mp-label){margin:11px auto 17px;color:#4a3b1a}\n.mp-last .mp-label{margin:0 auto 8px}\n.mp-last button{background:#fff8d9}\n.mp-footer{background:#201e19;color:#fffdf5;padding:17px 0}\n.mp-footer .mp-wrap{display:flex;justify-content:space-between;gap:12px;align-items:center;font-size:.87rem}\n@media(max-width:780px){\n .mp-nav-links{display:none}\n .mp-gallery,.mp-feature-grid,.mp-steps,.mp-course-list{grid-template-columns:repeat(2,minmax(0,1fr))}\n .mp-gallery .mp-shot:first-child,.mp-feature-grid .mp-feature:first-child,.mp-steps li:last-child{grid-column:1/-1}\n .aj-bonus-grid{grid-template-columns:repeat(2,minmax(0,1fr))}\n}\n@media(max-width:520px){\n .mp-hero h1 br{display:none}\n .mp-nav{min-height:60px}\n .mp-nav-cta{padding:5px 7px;font-size:.8rem}\n .mp-compare,.mp-package,.mp-course-list{grid-template-columns:1fr}\n .mp-course-list .aj-ai-class{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);align-items:center}\n .mp-course-list .aj-ai-class img{border-radius:5px;margin-left:5px;width:calc(100% - 5px)}\n .aj-ai-class-copy{padding:7px}\n .aj-ai-class-copy p{font-size:.79rem}\n .mp-shot figcaption{padding:8px;gap:5px}\n .mp-shot p,.aj-bonus-card-copy p{font-size:.8rem}\n .aj-bonus-card-copy{padding:8px}\n}\n@media(max-width:360px){\n .mp-actions{gap:9px 12px}.mp-hero .mp-actions .mp-button{width:100%}\n .mp-course-list .aj-ai-class{display:block}\n .mp-course-list .aj-ai-class img{margin:0;width:100%;border-radius:0}\n}\n.mp-top{background:#201e19;color:#fff9e8;padding-bottom:12px}\n.mp-nav-dock .mp-nav{margin-top:0;min-height:62px;padding:7px 9px 7px clamp(12px,2vw,24px);background:#fff7e5;color:#15140f;border:2px solid #14130c;border-radius:999px;box-shadow:0 4px 0 #100f0b}\n.mp-nav-dock .mp-nav-cta{border-radius:999px;background:#ffde59;box-shadow:0 2px 0 #15140f}\n.mp-top .mp-hero{padding-top:clamp(28px,4vw,55px);gap:clamp(16px,3vw,30px)}\n.mp-top .mp-hero-copy{gap:clamp(10px,1.7vw,18px)}\n.mp-top .mp-hero h1{font-size:clamp(1.32rem,3.32vw,3.15rem);font-weight:650;line-height:1.06}\n.mp-top .mp-hero h1 em{display:block;width:fit-content;max-width:100%;margin:.17em auto 0;padding:.15em .26em .16em;color:#1d180a;background:#ffde59;border-radius:9px;border:2px solid #15140f;box-shadow:0 5px 0 #100f0b;font-size:clamp(1.8rem,5vw,4.25rem);font-weight:900;transform:rotate(-.8deg)}\n.mp-top .mp-lead{color:#f6eedb}\n.mp-top .mp-fine{color:#e5dbc2}\n.mp-top .mp-link{border:1.5px solid #fff9e8;text-decoration:none;border-radius:999px;padding:10px 14px;min-height:45px}\n.mp-top .mp-link:hover{background:#fff9e8;color:#15140f}\n.mp-top .mp-button{border-radius:999px}\n.mp-top .mp-badges li{color:#221c0d;border:1.5px solid #14130c;box-shadow:0 2px 0 #0b0a07}\n.mp-highlights{display:grid;gap:8px;font-size:.87rem;font-weight:850}\n.mp-demo-cue{color:#ffde59;font-family:Raleway,system-ui,sans-serif;font-size:clamp(1rem,2vw,1.17rem);font-weight:760}\n.mp-top .mp-demo-frame{width:min(100%,1020px)}\n.mp-top :is(button,a):focus-visible{outline-color:#ffea83}\n.mp-nav-dock .mp-nav :is(a,button):focus-visible{outline-color:#79590c}\n@media(max-width:520px){\n .mp-nav-dock .mp-nav{min-height:52px}\n .mp-top .mp-hero h1 em{transform:none}\n .mp-top .mp-hero .mp-actions{gap:10px}\n}\n.mp-nav-dock{position:sticky;top:0;z-index:30;background:transparent;pointer-events:none;padding-block:calc(13px + env(safe-area-inset-top,0px)) 7px}\n.mp-nav-dock .mp-nav a:focus-visible{outline-color:#79590c}\n@media(max-width:520px){.mp-nav-dock{padding-block:calc(8px + env(safe-area-inset-top,0px)) 6px}.mp-landing [id]{scroll-margin-top:calc(76px + env(safe-area-inset-top,0px))}}\n.mp-landing{background-image:linear-gradient(#201e19 0 104px,transparent 104px)}\n.mp-nav-dock .mp-nav{pointer-events:auto;background:#0b0b0b;color:#fff;border-color:#ffffff32;box-shadow:0 4px 0 #0006}\n.mp-nav-dock .mp-logo{display:block;width:clamp(116px,16vw,146px);min-width:0;flex:0 1 auto}\n.mp-nav-dock .mp-logo img{display:block;width:100%;height:auto}\n.mp-nav-dock .mp-nav-links a{color:#fff}\n.mp-nav-dock .mp-nav :is(a,button):focus-visible{outline-color:#ffde59}\n.mp-proof .mp-section-head{margin-inline:auto;text-align:center;justify-items:center}\n.mp-proof .mp-section-head>p:not(.mp-label){max-width:52ch}\n.mp-proof-number{width:min(100%,560px);margin:0 auto clamp(16px,3vw,29px);display:grid;justify-items:center;gap:3px;padding:clamp(12px,2.5vw,22px);border:1.5px solid #18160e;border-radius:12px;background:#ffde59;color:#18160e;box-shadow:0 4px 0 #18160e;text-align:center}\n.mp-proof-number strong{font-family:var(--aj-heading-font);font-size:clamp(2.9rem,8vw,6rem);font-weight:900;line-height:.91;letter-spacing:-.075em;font-variant-numeric:tabular-nums}\n.mp-proof-number span{font-size:clamp(.85rem,2vw,1.05rem);font-weight:900}\n.mp-proof-gallery{--proof-gap:clamp(10px,1.8vw,18px);display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 2 * var(--proof-gap)) / 3);gap:var(--proof-gap);overflow-x:auto;overflow-y:hidden;overscroll-behavior-inline:contain;scroll-snap-type:x mandatory;scrollbar-color:#b49c39 #e9dfca;scrollbar-width:thin;padding:3px 3px 13px;margin:0;list-style:none}\n.mp-proof-gallery>li{min-width:0;scroll-snap-align:start;scroll-margin-inline:3px}\n.mp-proof-gallery .mp-shot{height:100%;position:relative;border:1px solid #9e9075;box-shadow:0 2px 0 #d4c8a9}\n.mp-proof-gallery .mp-shot img{background:#e8dfc9}\n.mp-proof-card-tag{position:absolute;left:8px;top:8px;border-radius:4px;border:1px solid #272216;background:#ffde59;padding:2px 6px;color:#1b170c;font-size:.66rem;font-weight:900;letter-spacing:.055em;text-transform:uppercase}\n.mp-proof-index{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:7px;margin-top:10px}\n.mp-proof-index a{display:grid;place-items:center;min-width:38px;min-height:38px;border:1px solid #857953;border-radius:999px;color:#211b0a;background:#fffdf7;text-decoration:none;font:900 .8rem/1 var(--aj-body-font)}\n.mp-proof-index a:is(:hover,:focus-visible){background:#ffde59}\n.mp-proof-tip{text-align:center;color:#5d5548;margin-top:8px;font-size:.83rem}\n@media(max-width:780px){.mp-proof-gallery{grid-auto-columns:calc((100% - var(--proof-gap)) / 2)}}\n@media(max-width:520px){.mp-proof-gallery{grid-auto-columns:calc(100% - 22px)}.mp-proof-index a{min-width:36px;min-height:36px}}\n.mp-proof-gallery .mp-shot img{aspect-ratio:8/5;background:#fff9e8}\n.mp-proof-gallery .mp-shot figcaption div{min-width:0;overflow-wrap:anywhere}\n.mp-proof-source{display:inline-block;margin-top:4px;font-size:.83rem;font-weight:900;text-underline-offset:3px}\n@media(min-width:781px){.mp-proof-gallery:not(:has(li:nth-child(4)))~:is(.mp-proof-index,.mp-proof-tip){display:none}}\n.mp-proof-wall{position:relative;isolation:isolate;display:grid;justify-items:center;align-content:center;gap:clamp(14px,2.3vw,24px);min-height:clamp(295px,36vw,510px);padding:28px 16px;overflow:hidden;background:#ddc68c;border-block:1px solid #cdb16d}\n.mp-proof-wall-tiles{position:absolute;z-index:-2;pointer-events:none;inset:-27% -9%;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:clamp(7px,1vw,15px);transform:rotate(-5deg) scale(1.03)}\n.mp-proof-wall-tiles img{width:100%;height:100%;min-height:0;object-fit:cover;border-radius:10px;border:1.5px solid #21190d;background:#fff9e8}\n.mp-proof-wall::after{content:\"\";position:absolute;inset:0;z-index:-1;background:linear-gradient(115deg,#2a210853,#2a21082f 46%,#21160c5e);pointer-events:none}\n.mp-proof-wall-card{width:min(100%,570px);padding:clamp(17px,3vw,32px) clamp(14px,3vw,34px);text-align:center;background:#fffdf7;border:1.5px solid #1b170c;border-radius:16px;box-shadow:0 5px 0 #1b170c,0 14px 38px #1b170c30;display:grid;justify-items:center;gap:6px}\n.mp-proof-wall-card .mp-label{color:#70540f}\n.mp-proof-wall-card strong{font:900 clamp(3.4rem,8.8vw,7.6rem)/.92 var(--aj-heading-font);letter-spacing:-.07em;color:#18160e;font-variant-numeric:tabular-nums}\n.mp-proof-wall-card .mp-proof-wall-lead{font:900 clamp(1rem,2.4vw,1.55rem)/1.13 var(--aj-heading-font)}\n.mp-proof-wall-card .mp-proof-wall-note{font-size:clamp(.83rem,1.55vw,.97rem);color:#5d5548}\n.mp-proof-wall .mp-proof-wall-cta{text-decoration:none;border-radius:999px}\n.mp-proof-wall+ .mp-wrap{margin-top:clamp(19px,3.5vw,38px)}\n@media(max-width:620px){\n .mp-proof-wall-tiles{inset:-16% -30%;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr))}\n .mp-proof-wall-tiles img{border-radius:6px}\n}\n</style>";

export function renderDirectHome(reference, shell) {
  const doc=parse(reference);
  const body=find(doc,n=>n.tagName==='body');
  const desktop=find(body,n=>byClass(n,'page-section')&&byClass(n,'main-page'));
  const hero=find(body,n=>byId(n,'hajji-brand-hero')),faq=find(body,n=>byId(n,'faq'));
  if(!desktop||!hero||!faq)throw Error('Missing AUTOJUALAN layout blocks');
  const grab = (root, id) => {
    const node = find(root, n => byId(n,id));
    if (!node) throw Error('Missing landing asset block: '+id);
    return node;
  };
  const safe = (...nodes) => {
    const fragment = {childNodes:nodes};
    cleanChildren(fragment);
    return serialize(fragment);
  };
  const demo = grab(hero,'autojualan-hero-video');
  const game = grab(desktop,'aj-game-bonus');
  const ebooks = grab(desktop,'bonus-ebook');
  const courses = all(desktop,n=>byClass(n,'aj-ai-class'));
  if (courses.length < 9) throw Error('Missing AUTOJUALAN classes');

  const button = (label = 'Daftar AUTOJUALAN') => '<button type="button" class="mp-button" data-hajji-checkout="1">'+label+' <span aria-hidden="true">→</span></button>';
  // Only use screenshots matched to published posts and cleared for public use.
  // Items: same-site filename, width, height, source channel, and caption.
  const galleryItems = [
  {
    "file": "bukti-threads-01.png",
    "w": 960,
    "h": 600,
    "title": "@abdulmajid3074",
    "date": "2 Desember 2026",
    "link": "https://www.threads.com/@abdulmajid3074/post/Dgbim5rCXC4",
    "text": "Pernah bantu orang tua pakai aplikasi, terus mereka malah lebih semangat daripada kita?"
  },
  {
    "file": "bukti-threads-02.png",
    "w": 960,
    "h": 600,
    "title": "@safaholidaytour",
    "date": "2 Desember 2026",
    "link": "https://www.threads.com/@safaholidaytour/post/DgbipAJiTBG",
    "text": "Tantangan kecil: sebutkan tiga istilah manasik yang kamu ingat. Nggak perlu buka Google dulu."
  },
  {
    "file": "bukti-threads-03.png",
    "w": 960,
    "h": 600,
    "title": "@haris_naufalia",
    "date": "2 Desember 2026",
    "link": "https://www.threads.com/@haris_naufalia/post/DgbipYAiS4Z",
    "text": "Tantangan kecil: sebutkan tiga istilah manasik yang kamu ingat. Nggak perlu buka Google dulu."
  }
];
  const proofHref = galleryItems.length ? '#demo' : '#autojualan-hero-video';
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const gallery = galleryItems.map(({file,w,h,title,date,link,text},i)=>{
    const number=String(i+1).padStart(2,'0');
    return '<li id="bukti-'+number+'"><figure class="mp-shot"><img width="'+w+'" height="'+h+'" loading="lazy" decoding="async" src="./lp3-media/'+escape(file)+'" alt="'+escape(title+' di Threads, '+date+': '+text)+'"><figcaption><small>'+number+'</small><div><strong>'+escape(title)+'</strong><p>Threads · '+escape(date)+'</p><a class="mp-proof-source" href="'+escape(link)+'" target="_blank" rel="noopener noreferrer">Buka postingan asli →</a></div></figcaption></figure></li>';
  }).join('');
  // These repeated tiles are decorative: the statistic below counts only distinct approved gallery items.
  const wallTiles = Array.from({length:12},(_,i)=>{
    const item=galleryItems[(i+Math.floor(i/3))%galleryItems.length];
    return item ? '<img width="'+item.w+'" height="'+item.h+'" src="./lp3-media/'+escape(item.file)+'" loading="lazy" decoding="async" alt="">' : '';
  }).join('');
  const galleryIndex = galleryItems.map(({title},i)=>{
    const number=String(i+1).padStart(2,'0');
    return '<a href="#bukti-'+number+'" aria-label="Lihat postingan '+number+': '+escape(title)+'">'+number+'</a>';
  }).join('');
  const courseList = safe(...courses);
  const demoMarkup = safe(demo);
  const gameMarkup = safe(game);
  const ebookMarkup = safe(ebooks);
  const faqMarkup = safe(faq).replace('kelas AI, kelas Bisnis &amp; Digital Marketing, ebook bisnis','kelas AI, e-book bisnis');
  const content = `
<main class="main-page mp-landing" id="atas">
<div class="mp-nav-dock">
<nav class="mp-nav mp-wrap" aria-label="Navigasi halaman">
 <a class="mp-logo" href="#atas"><img src="./lp3-media/autojualan-about-logo.png" width="700" height="250" alt="AUTOJUALAN"></a>
 <div class="mp-nav-links"><a href="${proofHref}">Bukti</a><a href="#fitur">Fitur</a><a href="#paket">Isi paket</a><a href="#faq">FAQ</a></div>
 <button class="mp-nav-cta" type="button" data-hajji-checkout="1">Daftar Sekarang <span aria-hidden="true">→</span></button>
</nav>
</div>
<div class="mp-top">
<section id="hajji-brand-hero" class="mp-hero mp-wrap" aria-labelledby="hajji-brand-heading">
 <div class="mp-hero-copy">
  <p class="mp-label"><span aria-hidden="true"></span> SISTEM PROMOSI AFILIASI</p>
  <h1 id="hajji-brand-heading">Kolamnya kamu siapkan.<br> <em>Promosinya kami bantu jalankan.</em></h1>
  <p class="mp-lead">Hubungkan Status WhatsApp atau Threads. Setelah aktif, AUTOJUALAN membantu menyiapkan dan menjadwalkan konten promosi, tanpa kamu harus menulis postingan dari nol setiap hari.</p>
  <div class="mp-actions">${button()}<a class="mp-link" href="${proofHref}">Lihat bukti posting <span aria-hidden="true">↓</span></a></div>
  <p class="mp-fine">Komisi berasal dari penjualan yang memenuhi ketentuan program.</p>
 </div>
 <div class="mp-highlights"><p>Yang bisa kamu jalankan dari satu tempat:</p><ul class="mp-badges" aria-label="Yang dibantu AUTOJUALAN"><li>✦ Status WhatsApp</li><li>✦ Threads</li><li>✦ Jadwal konten</li><li>✦ Pantau komisi</li></ul></div>
 <p class="mp-demo-cue" aria-hidden="true">Begini cara kerjanya ↓</p>
 <div class="mp-demo-frame">
  <div class="mp-window" aria-hidden="true"><i></i><i></i><i></i><span>AUTOJUALAN / AREA MEMBER</span></div>
  ${demoMarkup}
 </div>
 </section>
</div>
${galleryItems.length ? `<section id="demo" class="mp-band mp-cream mp-proof" aria-labelledby="mp-demo-title">
 <div class="mp-wrap" id="bukti">
  <header class="mp-section-head"><p class="mp-label">01 / BUKTI POSTING</p><h2 id="mp-demo-title">Ini postingan yang <em>sudah tayang.</em></h2><p>Tiga postingan Threads di akun member yang sudah tayang lewat AUTOJUALAN. Buka tautannya untuk melihat postingan asli.</p></header>
 </div>
 <div class="mp-proof-wall">
  <div class="mp-proof-wall-tiles" aria-hidden="true">${wallTiles}</div>
  <div class="mp-proof-wall-card">
   <p class="mp-label">Bukti posting AUTOJUALAN</p>
   <strong>${String(galleryItems.length).padStart(2,'0')}</strong>
   <p class="mp-proof-wall-lead">Postingan Threads sudah tayang</p>
   <p class="mp-proof-wall-note">Contoh dari akun member. Tautan aslinya ada di galeri.</p>
  </div>
  <a class="mp-button mp-proof-wall-cta" href="#paket">Lihat Paket AUTOJUALAN <span aria-hidden="true">→</span></a>
 </div>
 <div class="mp-wrap">
  <ol class="mp-proof-gallery" tabindex="0" aria-label="Galeri contoh AUTOJUALAN">${gallery}</ol>
  <nav class="mp-proof-index" aria-label="Pilih cuplikan">${galleryIndex}</nav>
  <p class="mp-proof-tip">Geser galeri atau pilih nomor untuk melihat gambar berikutnya.</p>
 </div>
</section>` : '<section id="demo" hidden></section>'}
<section id="fitur" class="mp-band" aria-labelledby="mp-feature-title"><div class="mp-wrap">
 <header class="mp-section-head"><p class="mp-label">02 / YANG DIKERJAKAN SISTEM</p><h2 id="mp-feature-title">Promosi rutin.<br>Tanpa mulai dari halaman kosong.</h2></header>
 <div class="mp-feature-grid">
  <article class="mp-feature mp-yellow"><span class="mp-number">01</span><h3>Konten disiapkan</h3><p>AUTOJUALAN menyiapkan materi promosi untuk kanal yang kamu pilih.</p></article>
  <article class="mp-feature"><span class="mp-number">02</span><h3>Jadwal dijalankan</h3><p>Setelah akun terhubung dan kamu mengaktifkan layanan, konten dijadwalkan ke kanal itu.</p></article>
  <article class="mp-feature"><span class="mp-number">03</span><h3>Progres terlihat</h3><p>Pantau jadwal, konten, dan komisi dari area member. Komisi dihitung dari penjualan yang memenuhi syarat.</p></article>
 </div>
 <div class="mp-compare"><p><strong class="mp-red">Yang biasanya bikin berat</strong>Menulis promosi tiap hari sambil tetap mengurus bisnis dan pelanggan.</p><p><strong>Yang tetap kamu pegang</strong>Bangun audiens yang tepat, tentukan kanal, lalu tanggapi orang yang berminat.</p></div>
</div></section>
<section id="cara-pakai" class="mp-band mp-ink" aria-labelledby="mp-steps-title"><div class="mp-wrap">
 <header class="mp-section-head"><p class="mp-label">03 / CARA MULAI</p><h2 id="mp-steps-title">Daftar. Hubungkan. Aktifkan.</h2><p>Mulai dari satu kanal dulu. Kamu nggak perlu menyiapkan website sendiri.</p></header>
 <ol class="mp-steps"><li><span>01</span><h3>Siapkan kolam</h3><p>Pilih Status WhatsApp atau Threads tempat audiensmu biasa membaca konten.</p></li><li><span>02</span><h3>Hubungkan akun</h3><p>Masuk ke area member dan ikuti panduan untuk menyambungkan kanal pilihanmu.</p></li><li><span>03</span><h3>Aktifkan dan pantau</h3><p>Cek jadwal promosi dan komisi dari penjualan yang tercatat.</p></li></ol>
 <div class="mp-actions">${button('Mulai AUTOJUALAN')}</div>
</div></section>
<section id="paket" class="mp-band mp-cream" aria-labelledby="mp-pack-title"><div class="mp-wrap">
 <header class="mp-section-head"><p class="mp-label">04 / ISI PAKET</p><h2 id="mp-pack-title">AUTOJUALAN dulu.<br><em>Bonusnya ikut masuk.</em></h2></header>
 <article class="mp-package">
  <img loading="lazy" decoding="async" width="720" height="600" src="./lp3-media/autojualan-product-white.webp" alt="Mockup paket AUTOJUALAN">
  <div><h3>Program AUTOJUALAN</h3><ul><li>Akses area member dan fitur jadwal promosi</li><li>Game Manasik Haji Digital 3D</li><li>Kelas AI dan e-book bisnis</li><li>Grup WhatsApp Support</li></ul><p>Cek harga dan total pembayaran di checkout sebelum melanjutkan.</p>${button('Cek harga &amp; daftar')}</div>
 </article>
</div></section>
<section class="mp-band mp-game" aria-label="Bonus game manasik"><div class="mp-wrap">${gameMarkup}</div></section>
<section class="mp-band mp-cream" aria-labelledby="aj-contents-heading"><div class="mp-wrap">
 <header class="mp-section-head"><p class="mp-label">BONUS / KELAS PRAKTIK</p><h2 id="aj-contents-heading">Belajar pakai AI.<br><em>Pulang bawa hasil.</em></h2><p>Mulai dari membuat asisten sendiri sampai mengolah bahan jadi konten yang siap dipakai.</p></header>
 <div class="mp-course-list">${courseList}</div>
</div></section>
<section class="mp-band" aria-label="Bonus e-book bisnis"><div class="mp-wrap">${ebookMarkup}</div></section>
<div class="mp-band mp-cream"><div class="mp-wrap">${faqMarkup}</div></div>
<section class="mp-band mp-last" aria-labelledby="mp-last-title"><div class="mp-wrap">
 <p class="mp-label">AUTOJUALAN</p><h2 id="mp-last-title">Mulai dari <em>satu kolam.</em></h2>
 <p>Siapkan kanalnya, lalu lihat apa yang bisa kamu jalankan dari area member.</p>
 <div class="mp-actions">${button()}</div>
</div></section>
<footer class="mp-footer"><div class="mp-wrap"><strong>AUTOJUALAN</strong><a href="#atas">Kembali ke atas ↑</a></div></footer>
</main>`;
  const n=parse(content);
  for(const id of ['hajji-brand-hero','hajji-brand-heading','autojualan-hero-video','aj-game-bonus','aj-contents-heading','bonus-ebook','faq']) {
    if(all(n,x=>byId(x,id)).length!==1)throw Error('Invalid native landing block: '+id);
  }
  if(all(n,x=>byId(x,'checkout')||byId(x,'autojualan-checkout-trigger')).length)throw Error('Duplicate checkout content');
  if(all(n,x=>get(x,'data-hajji-checkout')==='1').length!==5||all(n,x=>byClass(x,'aj-ai-class')).length!==courses.length)throw Error('Missing classes or checkout links');
  return replaceSlot(replaceSlot(shell,'STYLES',motionStructureStyles),'CONTENT',content);
}

