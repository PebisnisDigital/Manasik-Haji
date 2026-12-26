import {readMemberCookie,verifyMember} from '../../middleware.js';
import {pilotOwnerId,pilotMarker} from '../../server/cityOwnerPilot.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'||req.headers.host!=='autojualan.biz.id')return res.status(404).json({allowed:false});
 const id=pilotOwnerId();
 if(!id||!pilotMarker(req.headers.cookie))return res.status(404).json({allowed:false});
 const secret=readMemberCookie(new Request('https://autojualan.biz.id/',{headers:{cookie:String(req.headers.cookie??'')}}));
 const verdict=await verifyMember(secret,process.env,fetch,id);
 return res.status(verdict==='approved'?200:verdict==='unavailable'?503:404).json({allowed:verdict==='approved'});
}
