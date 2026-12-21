export type Person={id:string,name:string,role:string,email:string,active:boolean,uid?:string,linked?:boolean}
export type Row=Record<string,string>
/** GPS attendance site. lat/lng/radius/accuracy are in degrees and metres. */
export type Site={lat:number,lng:number,radius:number,accuracy:number,enabled:boolean,demo?:boolean,updated?:string,by?:string}
export type Project={start:string,end:string,reference:string,people:Person[],records:Row[],events:Row[],read:Record<string,string>,site?:Site|null,clientView?:Record<string,boolean>}
export const manager='Project manager',tech='Technician',client='Client',daily='Daily site test',weekly='Weekly local lab',finalLab='Final CSIR · Lucknow'
export type TestSpec={key:string,freq:string,target:string,lab:boolean,params:string[]}
export const testSpecs:TestSpec[]=[
 {key:'Physical',freq:'Daily (M1–4) · 3/wk (M5–6)',target:'120 + 24',lab:false,params:['Colour (Hazen)','Odour','pH','Turbidity (NTU)','TSS (mg/L)']},
 {key:'Chemical',freq:'3/wk (M1–4) · 1/wk (M5–6)',target:'48 + 8',lab:true,params:['BOD (mg/L)','COD (mg/L)','TDS (mg/L)','Oil & grease (mg/L)','Chloride (mg/L)','Sulphate (mg/L)','Nitrates (mg/L)','Total Alkalinity (mg/L)','Fluoride (mg/L)','Phenolic compounds (mg/L)','Total ammonia (mg/L)']},
 {key:'Biological',freq:'3/wk (M1–4) · 1/wk (M5–6)',target:'48 + 8',lab:true,params:['Total Coliforms (MPN/100mL)','E. coli (MPN/100mL)']},
 {key:'Toxic substances',freq:'2/wk (M1–4) · 2/mo (M5–6)',target:'32 + 4',lab:true,params:['Lead (mg/L)','Arsenic (mg/L)','Chromium (mg/L)','Mercury (mg/L)','Cadmium (mg/L)']},
 {key:'Monthly Comprehensive Test',freq:'Monthly (M1–6)',target:'4 + 2',lab:true,params:['Physical & Chemical summary','Biological & Toxic summary','Overall BIS 10500:2012 compliance']},
 {key:'Radioactive substances',freq:'One time (M1, M4, M6)',target:'2 + 1',lab:true,params:['Alpha emitters (Bq/L)','Beta emitters (Bq/L)']},
 {key:'Dermal & Toxicology',freq:'Monthly / One time (M2–4)',target:'7 + 9 opt.',lab:true,params:['Acute Dermatological Test','Sub-Acute Dermatological Test','Skin Sensitization Test','In-vitro Micronucleus (OECD 487)','In-vitro Chromosomal Aberration (OECD 473)','Bacterial Reverse Mutation AMES (OECD 471)']}
]
export const testStages=[...testSpecs.map(s=>s.key),daily,weekly,finalLab]
/** Client dashboard sections a manager can switch on or off. A missing setting means shown. */
export const clientSections:[string,string][]=[['Report','Daily reports and water volumes'],['Test','Water testing'],['Alert','Emergency alerts'],['Attendance','Attendance'],['Team','Team members'],['Document','Documents'],['Log','Activity log']]
export const clientCan=(p:{clientView?:Record<string,boolean>|null},k:string)=>p.clientView?.[k]!==false
export const kinds=['Attendance','Exception','Leave','Report','Test','Alert','Document']
/** Demo-only site: Women's Hostel, Hosur (approximate) with a 100 m radius. Never used for the project workspace. */
export const demoSite:Site={lat:12.74088,lng:77.82529,radius:100,accuracy:50,enabled:true,demo:true}
/** A location fix older than this (by the device's own timestamp vs. server time) is rejected as stale. */
export const maxFixAgeSeconds=120
export type Fix={lat:number,lng:number,accuracy:number,at:number}
export type Outcome='accepted'|'outside'|'low_accuracy'|'stale'|'not_configured'
export const outcomeLabels:Record<string,string>={outside:'Outside the site radius',low_accuracy:'Location accuracy too low',stale:'Location reading too old',denied:'Location permission denied',unavailable:'Location unavailable',not_configured:'Site not configured'}
/** Great-circle distance in metres (haversine, mean Earth radius). */
export function distanceMetres(a:{lat:number,lng:number},b:{lat:number,lng:number}){
 const R=6371008.8,rad=Math.PI/180,dLat=(b.lat-a.lat)*rad,dLng=(b.lng-a.lng)*rad
 const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLng/2)**2
 return 2*R*Math.asin(Math.min(1,Math.sqrt(h)))
}
export function siteReady(site:Site|null|undefined):site is Site{
 return !!site&&site.enabled&&Number.isFinite(site.lat)&&Number.isFinite(site.lng)&&!(site.lat===0&&site.lng===0)&&site.radius>0&&site.accuracy>0
}
/** Validates a raw fix from the client. Throws ProjectInputError for malformed input. */
export function parseFix(f:Row):Fix{
 const lat=Number(f.lat),lng=Number(f.lng),accuracy=Number(f.accuracy),at=Number(f.fixedAt)
 requireThat(f.lat!==''&&f.lng!==''&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180,'Location reading is invalid. Try again.')
 requireThat(Number.isFinite(accuracy)&&accuracy>0&&accuracy<1e6,'Location accuracy is missing. Try again.')
 requireThat(Number.isFinite(at)&&at>0,'Location time is missing. Try again.')
 return {lat,lng,accuracy,at}
}
/** Server-side decision for one attendance fix. `now` is the server clock. */
export function assessFix(site:Site|null|undefined,fix:Fix,now=Date.now()):{outcome:Outcome,distance?:number,age:number}{
 const age=Math.round((now-fix.at)/1000)
 if(!siteReady(site))return {outcome:'not_configured',age}
 const distance=Math.round(distanceMetres(site,fix)*10)/10
 // Allow small device clock skew into the future, but nothing older than the freshness window.
 if(age>maxFixAgeSeconds||age<-30)return {outcome:'stale',distance,age}
 if(fix.accuracy>site.accuracy)return {outcome:'low_accuracy',distance,age}
 if(distance>site.radius)return {outcome:'outside',distance,age}
 return {outcome:'accepted',distance,age}
}
export function openShift(p:Project,personId:string){return p.records.find(x=>x.kind==='Attendance'&&x.by===personId&&!x.out)}
function onLeave(p:Project,personId:string,day:string){return p.records.some(x=>x.kind==='Leave'&&x.by===personId&&x.status==='Approved'&&x.from<=day&&x.to>=day)}
function newId(kind:string){return kind.slice(0,3).toUpperCase()+'-'+crypto.randomUUID().slice(0,8).toUpperCase()}
function log(p:Project,by:string,created:string,action:string,r?:Row){p.events.unshift({id:crypto.randomUUID(),created,by,action,target:r?.id||'',kind:r?.kind||'Project'})}
/**
 * Applies a GPS-verified check in or check out at server time. Callers must have
 * already accepted the fix with assessFix. Returns the attendance record.
 */
export function punch(p:Project,me:Person,action:'Check in'|'Check out',geo:{distance:number,accuracy:number},now=Date.now()){
 requireThat(me.active&&me.role===tech,'Only active technicians can record attendance.')
 const today=dateKey(now),created=new Date(now).toISOString()
 let r=openShift(p,me.id)
 if(action==='Check in'){
  requireThat(!r,'You are already checked in.')
  requireThat(!p.records.some(x=>x.by===me.id&&x.kind==='Attendance'&&x.date===today),'Your shift for today is already recorded.')
  requireThat(!onLeave(p,me.id,today),'Approved leave covers today.')
  r={id:newId('Attendance'),kind:'Attendance',created,by:me.id,date:today,status:'On site',inVia:'GPS',inDist:String(geo.distance),inAcc:String(Math.round(geo.accuracy))}
  p.records.unshift(r)
 }else{
  requireThat(r,'You have no open shift to check out of.')
  r.out=created;r.status='Completed';r.outVia='GPS';r.outDist=String(geo.distance);r.outAcc=String(Math.round(geo.accuracy))
 }
 // A verified punch replaces any pending review request for the same action.
 for(const x of p.records)if(x.kind==='Exception'&&x.by===me.id&&x.status==='Pending'&&x.action===action){x.status='Superseded';x.reviewed=created;x.response='A verified GPS '+action.toLowerCase()+' was recorded.'}
 log(p,me.id,created,'Attendance · '+r.status,r)
 return r
}
export type Attempt={action:'Check in'|'Check out',reason:string,attempted:string,requestId?:string,distance?:number,accuracy?:number,lat?:number,lng?:number}
/** Records a pending exception for manager review. It never changes the confirmed shift. */
export function requestReview(p:Project,me:Person,a:Attempt,note:string,now=Date.now()){
 requireThat(me.active&&me.role===tech,'Only active technicians can request attendance review.')
 const text=note.trim()
 requireThat(text&&text.length<=2000,'Explain why the location could not be verified (up to 2,000 characters).')
 requireThat(['Check in','Check out'].includes(a.action),'Unknown attendance action.')
 requireThat(['outside','low_accuracy','denied','unavailable'].includes(a.reason),'This attempt cannot be sent for review. Retry instead.')
 requireThat(now-Date.parse(a.attempted)<=6*3600e3,'This attempt is too old to review. Try again from the site.')
 requireThat(!p.records.some(x=>x.kind==='Exception'&&x.by===me.id&&x.status==='Pending'&&x.action===a.action),'A review request for this action is already pending.')
 const day=dateKey(Date.parse(a.attempted)),shift=openShift(p,me.id)
 if(a.action==='Check in'){
  requireThat(!shift&&!p.records.some(x=>x.by===me.id&&x.kind==='Attendance'&&x.date===day),'Your shift for this day is already recorded.')
  requireThat(!onLeave(p,me.id,day),'Approved leave covers this day.')
 }else requireThat(shift,'You have no open shift to check out of.')
 const created=new Date(now).toISOString()
 const r:Row={id:newId('Exception'),kind:'Exception',created,by:me.id,date:day,status:'Pending',action:a.action,attempted:a.attempted,reason:a.reason,note:text}
 if(a.requestId)r.requestId=a.requestId
 if(shift&&a.action==='Check out')r.shift=shift.id
 if(a.distance!==undefined)r.distance=String(a.distance)
 if(a.accuracy!==undefined)r.accuracy=String(Math.round(a.accuracy))
 if(a.lat!==undefined&&a.lng!==undefined){r.lat=a.lat.toFixed(6);r.lng=a.lng.toFixed(6)}
 p.records.unshift(r)
 log(p,me.id,created,'Exception · '+a.action+' review requested',r)
 return r
}
export const dateKey=(d=Date.now())=>new Date(d+19800000).toISOString().slice(0,10)
export const offset=(date:string,n:number)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
export const short=(date:string,year=false)=>date?new Date(date.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:year?'numeric':undefined}):'—'
export const time=(iso:string)=>iso?new Date(iso).toLocaleTimeString('en-US',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}):'—'
export const stamp=(iso:string)=>iso?short(dateKey(Date.parse(iso)),true)+' · '+time(iso):'—'
export function seed(uid:string,email:string,demo:boolean,now=Date.now()):Project{
 const today=dateKey(now), day=(n:number)=>offset(today,n)
 const p:Project={start:demo?day(-42):'',end:demo?day(95):'',reference:demo?'DEMO-HSR-01':'',people:[{id:'owner',name:demo?'A. Multhazim':'Project lead',email,role:manager,active:true,uid}],records:[],events:[],read:{},site:demo?{...demoSite,updated:new Date(now).toISOString(),by:'owner'}:null}
 if(!demo)return p
 ;['Priya S.','Karthik R.','Divya M.','Arun K.','Nisha P.','Hosur client'].forEach((name,i)=>p.people.push({name,id:'p'+i,role:i===5?client:tech,active:true,email:''}))
 const at=(n:number,t:string)=>new Date(day(n)+'T'+t+':00+05:30').toISOString()
 function add(kind:string,n:number,t:string,i:number,status:string,fields:Row){
  const id=kind.slice(0,3).toUpperCase()+'-'+String(1001+p.records.length),created=at(n,t)
  p.records.unshift({id,kind,created,date:day(n),by:'p'+i,status,...fields})
 }
 const volumes=[[18.2,14.6],[23.8,19.4],[21.7,16.8],[26.5,21.2],[23.6,18.3],[29,23.7],[28,24.5]]
 for(let n=-29;n<=0;n++){
 const [input,treated]=volumes[(n+34)%7]
 if(n>=-6)for(let i=0;i<(n===0?4:5);i++)add('Attendance',n,'08:0'+i,i,n===0?'On site':'Completed',{inVia:'GPS',inDist:String(12+i*9),inAcc:String(8+i*3),...(n===0?{}:{out:at(n,'17:00'),outVia:'GPS',outDist:String(20+i*7),outAcc:String(10+i*2)})} as Row)
 add('Report',n,'09:15',0,n===0?'Submitted':'Approved',{input:String(input),treated:String(treated),black:'6.2',work:'Inspected the grey water inlet and logged tank volumes. Checked the separate black water line.',note:'No maintenance issues reported.',...(n<0?{reviewer:'owner',reviewed:at(n,'16:10')}:{})} as Row)
 if(n===-3||n===-10||n===-17||n===-24)add('Test',n,'10:00',1,'Reviewed',{sample:'HSR-C'+(120+n),stage:'Chemical',point:'Treated water tank',stream:'Treated grey water',lab:'Local lab · Hosur (demo)',results:'BOD (mg/L): 4 · COD (mg/L): 18 · TDS (mg/L): 310 · Chloride (mg/L): 42 · Sulphate (mg/L): 28 · Nitrates (mg/L): 6.5',reviewer:'owner',reviewed:at(n,'16:00')})
 if(n===-5||n===-12||n===-19)add('Test',n,'10:10',1,'Reviewed',{sample:'HSR-B'+(150+n),stage:'Biological',point:'Treated water tank',stream:'Treated grey water',lab:'Local lab · Hosur (demo)',results:'Total Coliforms (MPN/100mL): <2 · E. coli (MPN/100mL): Absent',reviewer:'owner',reviewed:at(n,'16:15')})
 if(n===-7||n===-21)add('Test',n,'10:15',1,'Reviewed',{sample:'HSR-T'+(180+n),stage:'Toxic substances',point:'Treated water tank',stream:'Treated grey water',lab:'NABL Lab · Hosur (demo)',results:'Lead (mg/L): <0.005 · Arsenic (mg/L): <0.005 · Chromium (mg/L): <0.01 · Mercury (mg/L): <0.001 · Cadmium (mg/L): <0.002',reviewer:'owner',reviewed:at(n,'16:30')})
 add('Test',n,'10:20',2,n===0?'Submitted':'Reviewed',{sample:'HSR-P'+(210+n),stage:'Physical',point:'Outlet 01',stream:'Treated grey water',lab:'Site',results:'Colour (Hazen): 5 · Odour: Agreeable · pH: 7.'+(2+Math.abs(n)%4)+' · Turbidity (NTU): 1.8 · TSS (mg/L): 4',...(n<0?{reviewer:'owner',reviewed:at(n,'16:20')}:{})} as Row)
 if(n===-4)add('Document',n,'11:00',0,'Filed',{by:'owner',title:'Weekly inspection register',category:'Inspection record',ref:'DEMO-IR-04',note:'Sample paper register · Site office, file 2'})
 if(n===-1)add('Leave',n,'12:10',4,'Pending',{from:day(2),to:day(3),note:'Personal leave'})
 }
 add('Exception',0,'08:14',4,'Pending',{action:'Check in',attempted:at(0,'08:12'),reason:'outside',distance:'184.6',accuracy:'14',lat:'12.742390',lng:'77.825940',note:'Phone showed me at the hostel gate. Started at the pump room.'})
 add('Alert',0,'10:35',1,'Open',{title:'Pump vibration',point:'Pump room 2',note:'Unusual vibration reported during the morning check. Inspection requested.'})
 p.events=p.records.slice(0,15).map(r=>({id:r.id,by:r.by,created:r.created,action:r.kind+' · '+r.status,target:r.id,kind:r.kind}))
 return p
}
/** Fields a client may see on an attendance record: confirmed times only, no location or review detail. */
const clientAttendance=['id','kind','date','by','created','out','status']
export function allowed(p:Project,me:Person){
 const admin=me.role===manager, isClient=me.role===client
 const visible=p.records.filter(r=>admin || (isClient ? r.kind!=='Leave' && r.kind!=='Exception' && clientCan(p,r.kind) && (r.kind!=='Report'||r.status==='Approved') && (r.kind!=='Test'||r.status==='Reviewed') : r.by===me.id||r.kind==='Alert'))
 const records=visible.map(r=>{
  if(admin)return r
  if(isClient&&r.kind==='Attendance')return Object.fromEntries(clientAttendance.filter(k=>r[k]!==undefined).map(k=>[k,r[k]])) as Row
  if(r.kind==='Exception'){const {lat:_lat,lng:_lng,...rest}=r;return rest as Row}
  return r
 })
 const ids=new Set(records.map(r=>r.id))
 const events=isClient&&!clientCan(p,'Log')?[]:p.events.filter(e=>admin||ids.has(e.target))
 // With the team section hidden, a client only learns the names behind records it can see.
 const authors=new Set(records.map(r=>r.by))
 const people=isClient&&!clientCan(p,'Team')?p.people.filter(u=>u.id===me.id||authors.has(u.id)):p.people
 // Only managers see site coordinates; technicians need the radius and whether GPS attendance is on.
 const site=p.site?admin?p.site:isClient?null:{lat:0,lng:0,radius:p.site.radius,accuracy:p.site.accuracy,enabled:siteReady(p.site),demo:p.site.demo}:null
 return {...p,site,clientView:Object.fromEntries(clientSections.map(([k])=>[k,clientCan(p,k)])),people:people.map(({id,name,role,email,active,uid})=>({id,name,role,email:admin?email:'',active,...(admin?{linked:!!uid}:{})})),records,events,read:{[me.id]:p.read[me.id]||''}}
}
export class ProjectInputError extends Error {}
export function requireThat(condition:unknown,msg:string):asserts condition{if(!condition)throw new ProjectInputError(msg)}
export function change(p:Project,me:Person,f:Row,file:Row={},now=Date.now()){
 const today=dateKey(now),created=new Date(now).toISOString(),id=crypto.randomUUID(),admin=me.role===manager
 const need=(k:string)=>{const s=f[k]?.trim();requireThat(s&&s.length<=2000,'Complete '+k+' (up to 2,000 characters).');return s}
 const date=(k:string)=>{const s=need(k);requireThat(/^\d{4}-\d\d-\d\d$/.test(s)&&isFinite(Date.parse(s))&&offset(s,0)===s,'Invalid date.');return s}
 const num=(k:string)=>{const n=Number(need(k));requireThat(isFinite(n)&&n>=0&&n<1e7,'Enter valid non-negative volumes.');return String(n)}
 let action=need('op'),r=p.records.find(x=>x.id===f.id)
 const note=f.note?.trim().slice(0,2000)||''
 function add(kind:string,status:string,fields:Row){
  r={id:kind.slice(0,3).toUpperCase()+'-'+id.slice(0,8).toUpperCase(),created,by:me.id,date:today,kind,status,...fields,...file}
  p.records.unshift(r)
 }
 const guard=(ok:unknown)=>requireThat(ok,'Action unavailable for this role or record status.')
 guard(me.active)
 if(['Add member','Edit member','Delete member','Project settings','Deactivate','Reactivate','Attendance site','Client view'].includes(action))r=undefined
 if(action==='Read'){p.read[me.id]=created;return}
 guard(me.role!==client)
 const field=me.role===tech
 switch(action){
 case 'Check in':case 'Check out':
  // Attendance is only recorded through the GPS-verified punch endpoint or an approved exception.
  throw new ProjectInputError('Use the GPS '+action.toLowerCase()+' button on My shift.')
 case 'Attendance site':{
  guard(admin)
  const lat=Number(need('siteLat')),lng=Number(need('siteLng')),radius=Number(need('radius')),accuracy=Number(need('siteAccuracy')),enabled=f.enabled==='1'
  requireThat(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!(lat===0&&lng===0),'Enter the site latitude and longitude in decimal degrees.')
  requireThat(Number.isInteger(radius)&&radius>=20&&radius<=2000,'Allowed radius must be a whole number from 20 to 2,000 metres.')
  requireThat(Number.isInteger(accuracy)&&accuracy>=5&&accuracy<=500,'Accuracy threshold must be a whole number from 5 to 500 metres.')
  p.site={lat:Math.round(lat*1e6)/1e6,lng:Math.round(lng*1e6)/1e6,radius,accuracy,enabled,demo:!!p.site?.demo,updated:created,by:me.id}
  action+=' · '+(enabled?'GPS attendance on':'GPS attendance off')+' · '+radius+' m';break}
 case 'Client view':{
  guard(admin)
  p.clientView=Object.fromEntries(clientSections.map(([k])=>[k,f['show'+k]==='1']))
  const hidden=clientSections.filter(([k])=>!p.clientView![k]).map(([,label])=>label)
  action+=' · '+(hidden.length?'hidden: '+hidden.join(', '):'all sections shown');break}
 case 'Approve exception':case 'Decline exception':{
  requireThat(r&&admin&&r.kind==='Exception','Record unavailable.')
  requireThat(r.status==='Pending','This review request has already been decided.')
  const reason=need('note')
  if(action==='Approve exception'){
   const u=p.people.find(x=>x.id===r!.by)
   requireThat(u&&u.active,'This technician is no longer active.')
   const at=r.attempted,day=dateKey(Date.parse(at))
   if(r.action==='Check in'){
    requireThat(!openShift(p,u.id)&&!p.records.some(x=>x.kind==='Attendance'&&x.by===u.id&&x.date===day),'A shift is already recorded for this day. Decline this request instead.')
    requireThat(!onLeave(p,u.id,day),'Approved leave covers this day. Decline this request instead.')
    const shift:Row={id:newId('Attendance'),kind:'Attendance',created:at,by:u.id,date:day,status:'On site',inVia:'Manager approved',exception:r.id}
    if(r.distance)shift.inDist=r.distance
    if(r.accuracy)shift.inAcc=r.accuracy
    if(r.photo){shift.inPhoto=r.photo;shift.inPhotoAt=r.photoAt}
    p.records.unshift(shift);r.result=shift.id
   }else{
    const shift=p.records.find(x=>x.id===r!.shift)
    requireThat(shift&&!shift.out&&shift.created<at,'The shift is no longer open. Decline this request instead.')
    shift.out=at;shift.status='Completed';shift.outVia='Manager approved';shift.outException=r.id
    if(r.distance)shift.outDist=r.distance
    if(r.accuracy)shift.outAcc=r.accuracy
    if(r.photo){shift.outPhoto=r.photo;shift.outPhotoAt=r.photoAt}
    r.result=shift.id
   }
  }
  r.status=action==='Approve exception'?'Approved':'Declined';r.reviewer=me.id;r.reviewed=created;r.response=reason
  action='Exception · '+r.action+' · '+r.status;break}
 case 'Request leave':{
  guard(field)
  const from=date('from'),to=date('to')
  requireThat(from>=today&&to>=from,'Choose a valid range from today onwards.')
  requireThat(!p.records.some(x=>x.by===me.id&&((x.kind==='Leave'&&x.status!=='Rejected'&&x.from<=to&&x.to>=from)||(x.kind==='Attendance'&&x.date>=from&&x.date<=to))),'This overlaps a shift or another leave request.')
  add('Leave','Pending',{from,to,note:need('note')});break}
 case 'Daily report':{
  const d=date('date')
  requireThat(d<=today,'Report date is in the future.')
  requireThat(!p.records.some(x=>x.kind==='Report'&&x.by===me.id&&x.date===d&&x.status!=='Returned'),'Your report for this date is already on file.')
  const wl=f.waterLevel?.trim();if(wl){const n=Number(wl);requireThat(isFinite(n)&&n>=0&&n<1e8,'Enter a valid non-negative water level (L).')}
  const blk=f.black?.trim();const blackVal=blk?num('black'):'0'
  add('Report','Submitted',{date:d,input:num('input'),treated:num('treated'),black:blackVal,...(wl?{waterLevel:String(Number(wl))}:{}),work:need('work'),note});break}
 case 'Log test':{
  const d=date('date'),stage=need('stage'),sample=need('sample')
  guard(testStages.includes(stage))
  const spec=testSpecs.find(s=>s.key===stage)
  const needsLab=spec?spec.lab:stage!==daily
  requireThat(d<=today,'Sample date is in the future.')
  requireThat(!p.records.some(x=>x.kind==='Test'&&x.sample.toLowerCase()===sample.toLowerCase()&&x.status!=='Returned'),'Sample ID already in use.')
  requireThat(!needsLab||file.key,'Attach the laboratory report.')
  add('Test','Submitted',{date:d,stage,sample,stream:need('stream'),point:need('point'),lab:needsLab?need('lab'):'Site',results:need('results'),note});break}
 case 'Raise alert':add('Alert','Open',{title:need('title'),point:need('point'),note:need('note')});break
 case 'Register document':{
  guard(admin)
  const ref=need('ref')
  requireThat(!p.records.some(x=>x.kind==='Document'&&x.ref.toLowerCase()===ref.toLowerCase()),'Use a unique document reference, including revision.')
  requireThat(date('date')<=today,'Issue date is in the future.')
  requireThat(file.key||note,'Add a paper file location or attach a scan.')
  add('Document','Filed',{title:need('title'),ref,category:need('category'),date:date('date'),note});break}
 case 'Add member':{
  guard(admin)
  const email=need('email').toLowerCase(),role=need('role')
  guard([tech,manager,client].includes(role))
  requireThat(/^\S+@\S+\.\S+$/.test(email)&&!p.people.some(x=>x.email.toLowerCase()===email),'Use a unique email address.')
  p.people.push({id,name:need('name'),role,active:true,email});action+=' · '+need('name');break}
 case 'Edit member':{
  guard(admin)
  const u=p.people.find(x=>x.id===f.id)
  requireThat(u&&u.id!=='owner','Member unavailable.')
  const name=need('name'),email=need('email').toLowerCase(),role=need('role')
  guard([tech,manager,client].includes(role))
  if(u.id===me.id)requireThat(role===manager,'Cannot change your own role.')
  requireThat(/^\S+@\S+\.\S+$/.test(email)&&!p.people.some(x=>x.id!==u.id&&x.email.toLowerCase()===email),'Use a unique email address.')
  if(u.email.toLowerCase()!==email)delete u.uid
  u.name=name;u.email=email;u.role=role;action+=' · '+u.name;break}
 case 'Delete member':{
  guard(admin)
  const u=p.people.find(x=>x.id===f.id)
  requireThat(u&&u.id!=='owner'&&u.id!==me.id,'Member unavailable.')
  requireThat(!p.records.some(x=>x.by===u.id||x.reviewer===u.id||x.ackBy===u.id||x.printer===u.id),'This member has project records. Deactivate them instead to preserve audit history.')
  p.people=p.people.filter(x=>x.id!==u.id);action+=' · '+u.name;break}
 case 'Deactivate':case 'Reactivate':{
  const u=p.people.find(x=>x.id===f.id)
  requireThat(admin&&u&&u.id!=='owner'&&u.id!==me.id,'Member unavailable.')
  requireThat(!p.records.some(x=>x.kind==='Attendance'&&x.by===u.id&&!x.out),'Check out before deactivation.')
  u.active=action==='Reactivate';action+=' · '+u.name;break}
 case 'Project settings':
  guard(admin);requireThat(date('start')<date('end'),'Check project dates.')
  p.start=date('start');p.end=date('end');p.reference=need('reference');break
 default:{
  requireThat(r&&admin,'Record unavailable.')
  const route:Record<string,Record<string,string>>={'Leave:Pending':{Approve:'Approved',Reject:'Rejected'},'Report:Submitted':{Approve:'Approved',Return:'Returned'},'Test:Submitted':{'Mark reviewed':'Reviewed',Return:'Returned'},'Alert:Open':{Acknowledge:'Acknowledged'},'Alert:Acknowledged':{Resolve:'Resolved'}}
  if(action==='Register print'){
   guard(['Document','Test','Report'].includes(r.kind))
   r.printRef=need('printRef');r.printed=created;r.printer=me.id;action+=' · '+r.printRef
  }else{
   const next=route[r.kind+':'+r.status]?.[action]
   guard(typeof next==='string')
   if(['Resolve','Return','Reject'].includes(action))need('note')
   if(r.kind==='Leave'&&next==='Approved')requireThat(!p.records.some(x=>x.kind==='Attendance'&&x.by===r!.by&&x.date>=r!.from&&x.date<=r!.to),'A recorded shift conflicts with these dates.')
   r.status=next;r.reviewer=me.id;r.reviewed=created;r.response=note
   if(action==='Acknowledge'){r.ack=created;r.ackBy=me.id}
   action=r.kind+' · '+next
  }
 }}
 p.events.unshift({id,created,by:me.id,action,target:r?.id||'',kind:r?.kind||'Project'})
}
