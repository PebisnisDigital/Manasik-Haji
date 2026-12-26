/** Clear obsolete pilot-only cookie when users return to official member area. */
export const CITY_PILOT_COOKIE='city_owner_pilot';
export const pilotCookie=()=>CITY_PILOT_COOKIE+'=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
export function pilotMarker(cookie=''){return String(cookie).split(';').map(value=>value.trim()).some(value=>value===CITY_PILOT_COOKIE+'=1');}
