const day = new Intl.DateTimeFormat('id-ID', {
 timeZone:'Asia/Jakarta', day:'2-digit', month:'short', year:'numeric'
});
const clock = new Intl.DateTimeFormat('en-GB', {
 timeZone:'Asia/Jakarta', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});

export function registrationTime(stamp:string | null | undefined){
 const instant=Date.parse(stamp??'');
 if(!Number.isFinite(instant))return {date:'—',time:''};
 return {date:day.format(instant),time:clock.format(instant)+' WIB'};
}
