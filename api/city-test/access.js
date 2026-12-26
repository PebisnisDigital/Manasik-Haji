/** Retired test-only authorization endpoint. Official member access uses the existing registration session. */
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(410).json({allowed:false});
}
