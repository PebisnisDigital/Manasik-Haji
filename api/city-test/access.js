import {readMemberCookie,verifyMember} from '../../middleware.js';
import {pilotOwnerId,pilotCookie} from '../../server/cityOwnerPilot.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'||req.headers.host!=='autojualan.biz.id')return res.status(404).json({allowed:false});
 const secret=readMemberCookie(new Request('https://autojualan.biz.id/',{headers:{cookie:String(req.headers.cookie??'')}}));
 if(!secret)return res.status(404).json({allowed:false,reason:'session'});
 // This allowlist is resolved in the Node function, not the Edge bundle.
 const id=pilotOwnerId(process.env);
 if(!id)return res.status(503).json({allowed:false,reason:'unavailable'});
 const verdict=await verifyMember(secret,process.env,fetch,id);
 if(verdict!=='approved')return res.status(verdict==='unavailable'?503:404).json({allowed:false,reason:verdict==='unavailable'?'unavailable':'restricted'});
 // Readonly marker is a restriction, never authorization. Keep it HttpOnly,
 // host-only and short-lived, and refresh only after the verified owner check.
 res.setHeader('Set-Cookie',pilotCookie(true));
 return res.status(200).json({allowed:true});
}
