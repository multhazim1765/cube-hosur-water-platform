'use client'
import React,{useState,useEffect,useRef} from 'react'
import {LayoutDashboard,Users,ClipboardList,FlaskConical,Bell,Settings,FolderOpen,CalendarDays,CalendarClock,CalendarCheck2,TriangleAlert,MapPin,Plus,ChevronDown,PanelLeft,Menu,X,Activity,Check,FileText,Droplets,Waves,LockKeyhole,Search,Download,Printer,UserPlus,Clock3,LogIn,LogOut,OctagonAlert,BookOpenCheck,History,Building2,TestTubeDiagonal,ChevronRight,ShieldAlert,Inbox,CircleCheck,ClipboardCheck,RefreshCw,ClipboardPenLine,FileCheck2,Beaker,UserRound,CalendarOff,CloudUpload} from 'lucide-react'
import TestingPanel from './testing-panel'
import SelfieCapture,{type Selfie} from './selfie-capture'
import {PrivateDownload,PrivatePhoto} from './private-media'
import {clientFetch,navigateTo,isNativeApp,locateAttendance} from '../lib/client-runtime'
import {manager,tech,client,daily,weekly,finalLab,testSpecs,short,stamp,time,offset,dateKey,outcomeLabels,clientCan,clientSections,type Project,type Person,type Row} from './model'
type Data=Project&{me:string,owner:boolean,version:number,today:string,demo:boolean,invites?:Record<string,string>,mail?:boolean,serverTime?:string}
type Invitation={sent:boolean,link?:string,expires?:string,error?:string}
type Icon=typeof Waves
const pages:Record<string,[string,Icon]>={
 Home:['Overview',LayoutDashboard],Test:['Water testing',FlaskConical],Report:['Daily reports',ClipboardList],Alert:['Emergency alerts',TriangleAlert],
 Attendance:['Attendance',CalendarCheck2],Leave:['Leave requests',CalendarClock],Team:['Technicians',Users],
 Document:['Documents',FolderOpen],Log:['Activity log',History],Settings:['Project settings',Settings]}
const verbs:Row={Test:'Log test',Report:'Daily report',Alert:'Raise alert',Leave:'Request leave',Team:'Add member',Document:'Register document'}
const tones:Row={Test:'blue',Report:'purple',Alert:'red',Leave:'orange',Attendance:'teal',Exception:'orange',Document:'blue',Team:'teal'}
const labels:Row={Test:'Water test',Report:'Daily report',Alert:'Emergency alert',Leave:'Leave request',Attendance:'Attendance',Exception:'Attendance review',Document:'Document'}
const initials=(name:string)=>name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()
function Status({s}:{s:string}){
 const tone=['Resolved','Approved','Reviewed','Completed','On site','Filed','Active'].includes(s)?'teal':['Returned','Rejected','Open','Declined'].includes(s)?'red':['Pending','Acknowledged','Submitted','Invited'].includes(s)?'orange':'muted'
 return <span className={'pill '+tone}>{s==='Submitted'?'In review':s}</span>
}
function Box({icon:I,tone='blue'}:{icon:Icon,tone?:string}){return <span className={'box '+tone}><I size={20}/></span>}
function Empty({children}:{children:React.ReactNode}){return <div className="empty"><Inbox/>{children}</div>}
function Chart({rows,today}:{rows:Row[],today:string}){
 const [range,setRange]=useState(7),[hover,setHover]=useState(-1)
 const days=Array.from({length:range},(_,i)=>offset(today,i-range+1))
 const data=days.map(d=>{const a=rows.filter(r=>r.date===d&&r.status!=='Returned');return a.length?['input','treated'].map(k=>Number(a.reduce((v,r)=>v+Number(r[k]),0).toFixed(2))):null})
 const max=Math.max(0.1,...data.flatMap(d=>d||[]))
 const unit=Math.pow(10,Math.floor(Math.log10(max/4))),step=Math.ceil(max/4/unit)*unit
 const x=(i:number)=>100*i/(range-1),y=(n:number)=>100-n/(4*step)*100
 function path(k:number,area=false){
 let str=''
 data.forEach((d,i)=>{
 if(!d)return
 const prev=data[i-1]
 if(!prev)str+=' M'+x(i)+' '+y(d[k])
 else{const mid=(x(i)+x(i-1))/2;str+=' C'+mid+' '+y(prev[k])+' '+mid+' '+y(d[k])+' '+x(i)+' '+y(d[k])}
 if(area&&!data[i+1]){let j=i;while(data[j-1])j--;str+=' L'+x(i)+' 100 L'+x(j)+' 100 Z'}
 })
 return str
 }
 return <section className="card chart">
 <div className="row"><h2>Water treatment</h2><select aria-label="Chart period" value={range} onChange={e=>{setRange(Number(e.target.value));setHover(-1)}}>{[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></div>
 <div className="legend"><span>Grey water inlet</span><span>Treated water</span><small>Volume (kL)</small></div>
 {!data.some(Boolean)?<Empty>No volumes recorded for this period</Empty>:<div className="plot" onMouseLeave={()=>setHover(-1)} onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();setHover(Math.max(0,Math.min(range-1,Math.round((e.clientX-b.left)/b.width*(range-1)))))}}>
 {[0,1,2,3,4].map(i=><div className="gridline" key={i} style={{bottom:i*25+'%'}}><small>{+(i*step).toPrecision(4)}</small></div>)}
 <svg viewBox="0 0 100 100" preserveAspectRatio="none">{['#246bf5','#0cb699'].map((c,k)=><g key={c}><defs><linearGradient id={'g'+k} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity=".17"/><stop offset="100%" stopColor={c} stopOpacity=".012"/></linearGradient></defs><path d={path(k,true)} fill={'url(#g'+k+')'}/><path d={path(k)} fill="none" stroke={c} strokeWidth="2.8" vectorEffect="non-scaling-stroke"/></g>)}</svg>
 {days.map((d,i)=><React.Fragment key={d}>{(range===7||i===range-1||i%(range===14?3:6)===0)&&<small className="xlabel" style={{left:x(i)+'%'}}>{short(d)}</small>}
 {data[i]?.map((n,k)=><i key={k} className={'marker m'+k} style={{left:x(i)+'%',top:y(n)+'%'}}/>)}</React.Fragment>)}
 {hover>=0&&<div className="tip" style={{left:Math.min(83,Math.max(17,x(hover)))+'%'}}>{short(days[hover])}<br/>{data[hover]?<>Inlet {data[hover][0]} kL<br/>Treated {data[hover][1]} kL</>:'No report'}</div>}
 </div>}</section>
}
type Phase='idle'|'camera'|'locating'|'sending'|'saved'|'outside'|'low_accuracy'|'stale'|'denied'|'unavailable'|'failed'|'rejected'|'not_configured'|'review'|'reviewing'
type Gps={phase:Phase,action:'Check in'|'Check out',message?:string,requestId?:string,distance?:number,accuracy?:number,radius?:number,limit?:number,at?:string,reason?:string}
type Fix={lat:number,lng:number,accuracy:number,fixedAt:number}
const uuid=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16))
function attachSelfie(fd:FormData,photo:Selfie){
 fd.set('selfie',photo.blob,'attendance-selfie.jpg');fd.set('photoTakenAt',String(photo.capturedAt));fd.set('faceCount','1')
}
function AttendancePhotos({record,url}:{record:Row,url:string}){
 const photos=record.kind==='Attendance'?[['in','Check-in selfie',record.inPhoto,record.inPhotoAt],['out','Check-out selfie',record.outPhoto,record.outPhotoAt]]:record.kind==='Exception'?[['review','Attendance review selfie',record.photo,record.photoAt]]:[]
 if(!photos.some(p=>p[2]))return null
 return <div className="attendance-photos">{photos.filter(p=>p[2]).map(([side,label,,at])=><figure key={side}><PrivatePhoto src={url+'&photo='+encodeURIComponent(record.id)+'&side='+side} alt={label}/><figcaption>{label}{at&&<small>Captured {stamp(at)} IST</small>}</figcaption></figure>)}</div>
}
/**
 * GPS check in / check out. Location is requested only when the technician taps the button.
 * Nothing is shown as saved until the server confirms the punch.
 */
function Punch({d,me,url,onData,notify}:{d:Data,me:Person,url:string,onData:(next:Data)=>void,notify:(s:string)=>void}){
 const [gps,setGps]=useState<Gps>({phase:'idle',action:'Check in'})
 const fixRef=useRef<Fix|null>(null)
 const photoRef=useRef<Selfie|null>(null)
 const today=d.today,mine=d.records.find(r=>r.kind==='Attendance'&&r.by===me.id&&!r.out),done=d.records.some(r=>r.kind==='Attendance'&&r.by===me.id&&r.date===today)
 const leave=d.records.some(r=>r.kind==='Leave'&&r.by===me.id&&r.status==='Approved'&&r.from<=today&&r.to>=today)
 const pending=d.records.filter(r=>r.kind==='Exception'&&r.by===me.id&&r.status==='Pending')
 const last=d.records.filter(r=>r.kind==='Attendance'&&r.by===me.id).flatMap(r=>[r.created,r.out].filter(Boolean)).sort().pop()
 const site=d.site,ready=!!site?.enabled
 const action:'Check in'|'Check out'=mine?'Check out':'Check in'
 const busy=['camera','locating','sending','reviewing'].includes(gps.phase)
 const canPunch=ready&&!leave&&(!!mine||!done)
 async function send(act:'Check in'|'Check out',requestId:string,fix:Fix,photo:Selfie,retry=1):Promise<void>{
  setGps({phase:'sending',action:act,requestId})
  const fd=new FormData()
  fd.set('op','Attendance punch');fd.set('action',act);fd.set('requestId',requestId)
  fd.set('lat',String(fix.lat));fd.set('lng',String(fix.lng));fd.set('accuracy',String(fix.accuracy));fd.set('fixedAt',String(fix.fixedAt))
  attachSelfie(fd,photo)
  let res:Response
  try{res=await clientFetch(url,{method:'POST',headers:{'X-Cube':'1'},body:fd})}
  catch{
   // Same request id on retry: the server returns the original outcome instead of punching twice.
   if(retry>0){await new Promise(r=>setTimeout(r,1500));return send(act,requestId,fix,photo,retry-1)}
   setGps({phase:'failed',action:act,requestId,message:'No connection to the server. Your attendance has not been saved.'});return
  }
  if(res.status===401){navigateTo('/sign-in');return}
  const body=await res.json().catch(()=>null) as (Data&{result?:Gps&{outcome:string},error?:string})|null
  if(!res.ok||!body?.result){
   if(res.status>=500||!body)setGps({phase:'failed',action:act,requestId,message:body?.error||'The server could not save your attendance. Try again.'})
   else setGps({phase:'rejected',action:act,message:body.error||'Attendance could not be recorded.'})
   return
  }
  if(body.version)onData(body)
  const r=body.result,outcome=r.outcome as Phase|'accepted'
  if(outcome==='accepted'){photoRef.current=null;fixRef.current=null;setGps({phase:'saved',action:act,at:r.at,distance:r.distance});notify(act==='Check in'?'Check-in saved.':'Check-out saved.');return}
  setGps({phase:outcome==='rejected'?'rejected':outcome as Phase,action:act,requestId,message:r.message,distance:r.distance,accuracy:r.accuracy,radius:r.radius,limit:r.limit})
 }
 function start(act:'Check in'|'Check out'){
  if(busy)return
  photoRef.current=null;fixRef.current=null
  setGps({phase:'camera',action:act})
 }
 function locate(act:'Check in'|'Check out',photo:Selfie){
  photoRef.current=photo
  setGps({phase:'locating',action:act})
  const requestId=uuid()
  void locateAttendance().then(
   fix=>{fixRef.current=fix;void send(act,requestId,fix,photo)},
   err=>setGps(err.code===1
    ?{phase:'denied',action:act,reason:'denied',message:'Location permission is blocked for this site. Allow location in your browser settings, then retry.'}
    :{phase:'unavailable',action:act,reason:'unavailable',message:err.code===3?'Finding your location took too long. Move to open sky and retry.':err.message||'Your phone could not determine its location. Turn on location services and retry.'}))
 }
 async function requestReview(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const note=String(new FormData(e.currentTarget).get('note')||'')
  const prev=gps
  setGps({...prev,phase:'reviewing'})
  const fd=new FormData()
  fd.set('op','Attendance review');fd.set('action',prev.action);fd.set('note',note)
  if(prev.requestId&&(prev.phase==='outside'||prev.phase==='low_accuracy'))fd.set('requestId',prev.requestId);else fd.set('reason',prev.reason||'unavailable')
  if(photoRef.current)attachSelfie(fd,photoRef.current)
  try{
   const res=await clientFetch(url,{method:'POST',headers:{'X-Cube':'1'},body:fd})
   if(res.status===401){navigateTo('/sign-in');return}
   const body=await res.json() as Data&{result?:{message:string},error?:string}
   if(!res.ok)throw Error(body.error||'Review request failed.')
   if(body.version)onData(body)
   setGps({phase:'review',action:prev.action,message:body.result?.message})
   photoRef.current=null;fixRef.current=null
   notify('Review request sent to your manager.')
  }catch(err){setGps({...prev,message:(err instanceof Error?err.message:'Review request failed.')+' Your shift status has not changed.'})}
 }
 const retry=()=>gps.phase==='failed'&&gps.requestId&&fixRef.current&&photoRef.current?void send(gps.action,gps.requestId,fixRef.current,photoRef.current):start(gps.action)
 const canReview=['outside','low_accuracy','denied','unavailable'].includes(gps.phase)&&!!photoRef.current&&!pending.some(r=>r.action===gps.action)
 const tone=gps.phase==='saved'||gps.phase==='review'?'good':['outside','rejected','failed','denied','not_configured'].includes(gps.phase)?'bad':['low_accuracy','stale','unavailable'].includes(gps.phase)?'warn':''
 const title:Record<Phase,string>={idle:'',camera:'Taking your selfie…',locating:'Finding your location…',sending:'Confirming with the server…',saved:gps.action==='Check in'?'Check-in saved':'Check-out saved',outside:'Outside the site',low_accuracy:'Location accuracy too low',stale:'Location reading too old',denied:'Location permission denied',unavailable:'Location unavailable',failed:'Connection failed',rejected:'Not recorded',not_configured:'Site not set up',review:'Review requested',reviewing:'Sending review request…'}
 const status=leave?'On approved leave today':mine?'On site since '+time(mine.created):done?'Shift completed':'Not checked in'
 return <section className="card punch" aria-live="polite">
  <div className="punchhead"><div><small>Attendance today · {short(today,true)}</small><h2>{status}</h2></div><Status s={mine?'On site':done?'Completed':leave?'On leave':'Off site'}/></div>
  <div className="punchfacts">
   <div><small>Assigned site</small><b>Women’s Hostel, Hosur</b><small>{ready?'Within '+site!.radius+' m of the site'+(site!.demo?' · demo':''):'GPS attendance not set up'}</small></div>
   <div><small>Last attendance</small><b className="mono">{last?stamp(last):'None yet'}</b><small>India Standard Time</small></div>
  </div>
  {pending.map(r=><div key={r.id} className="notice"><Clock3/>{r.action} review pending since {time(r.attempted)} · your shift status is unchanged until your manager decides.</div>)}
  {!ready&&<div className="notice"><MapPin/>Your project manager must set the site location before GPS attendance can be used.</div>}
  {canPunch&&gps.phase!=='camera'&&<button className="primary bigpunch" disabled={busy} onClick={()=>start(action)}>{busy?<RefreshCw className="spin"/>:mine?<LogOut/>:<LogIn/>}{busy?title[gps.phase]:action}</button>}
  {gps.phase==='camera'&&<SelfieCapture action={gps.action} onConfirm={photo=>locate(gps.action,photo)} onCancel={()=>{photoRef.current=null;setGps({phase:'idle',action})}}/>}
  {canPunch&&gps.phase==='idle'&&<small>A selfie with one visible face is required for each check-in and check-out. Your camera and location are used only for this attendance attempt.</small>}
  {gps.phase!=='idle'&&!busy&&<div className={'gps '+tone} role={tone==='bad'?'alert':'status'}>
   <strong>{tone==='good'?<CircleCheck size={18}/>:<OctagonAlert size={18}/>}{title[gps.phase]}{gps.phase==='saved'&&gps.at?' · '+time(gps.at)+' IST':''}</strong>
   {gps.message&&gps.phase!=='saved'&&<small>{gps.message}</small>}
   {gps.phase==='outside'&&gps.distance!==undefined&&<small>You are about {Math.round(gps.distance)} m from the site. The allowed radius is {gps.radius} m.</small>}
   {gps.phase==='low_accuracy'&&<small>Your phone reported ±{gps.accuracy} m. At most ±{gps.limit} m is accepted. Step outside or wait a moment, then retry.</small>}
   {gps.phase==='stale'&&<small>Retry to take a fresh reading.</small>}
   {['outside','low_accuracy','stale','denied','unavailable','failed','rejected'].includes(gps.phase)&&<small>Your attendance has not been recorded.</small>}
   {gps.phase!=='saved'&&gps.phase!=='review'&&<div className="actions">
    {['outside','low_accuracy','stale','denied','unavailable','failed'].includes(gps.phase)&&<button className="secondary" onClick={retry}><RefreshCw/>Retry</button>}
    <button className="link" onClick={()=>{photoRef.current=null;fixRef.current=null;setGps({phase:'idle',action})}}>Dismiss</button>
   </div>}
   {canReview&&<form onSubmit={requestReview}><label>Request manager review<textarea name="note" rows={2} maxLength={2000} required placeholder="Where are you and why could your location not be verified?"/></label><div className="actions"><button className="primary">Request manager review</button></div><small>A manager must approve the request before it counts. Your shift status stays as it is until then.</small></form>}
  </div>}
 </section>
}
export default function Portal(){
 const [data,setData]=useState<Data|null>(null),[page,setPage]=useState('Home'),[dialog,setDialog]=useState(''),[selected,setSelected]=useState(''),[drawer,setDrawer]=useState(false),[collapse,setCollapse]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState(''),[date,setDate]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState(''),[stage,setStage]=useState(testSpecs[0].key),[offline,setOffline]=useState(false),[live,setLive]=useState(false),[reportUnit,setReportUnit]=useState<'kL'|'L'>('kL'),[invitation,setInvitation]=useState<Invitation|null>(null)
 const gen=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),modal=useRef<HTMLDialogElement>(null),versionRef=useRef(0),channelRef=useRef<BroadcastChannel|null>(null)
 versionRef.current=data?.version||0
 function notify(s:string){setToast(s);clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(''),3500)}
 const api=(d:Data)=>'/api?mode='+(d.demo?'demo':'project')+'&role='+encodeURIComponent(d.me)
 async function load(url:string,reset=false){
 const n=++gen.current
 try{
 const res=await clientFetch(url,{cache:'no-store'});const d=await res.json() as Data&{error:string}
 if(n!==gen.current)return
 if(res.status===401){sessionStorage.removeItem('cubeWorkspace');navigateTo('/sign-in');return}
 if(!res.ok){if(res.status===403){setData(null);sessionStorage.removeItem('cubeWorkspace')}throw Error(d.error)}
 setData(d);setOffline(false);setError('')
 if(reset){go('Home');sessionStorage.setItem('cubeWorkspace',api(d))}
 }catch(e){if(n===gen.current){setOffline(true);setError(e instanceof Error?e.message:'Connection failed');if(reset)sessionStorage.removeItem('cubeWorkspace')}}
 }
 useEffect(()=>{load(sessionStorage.getItem('cubeWorkspace')||'/api',true)},[])
 useEffect(()=>{
  if(!data)return
  const mode=data.demo?'demo':'project',base=api(data)
  if(isNativeApp()){
   let refreshing=false
   const refresh=()=>{if(document.hidden||refreshing)return;refreshing=true;void load(base).finally(()=>{refreshing=false})}
   const timer=setInterval(refresh,15000)
   document.addEventListener('visibilitychange',refresh);window.addEventListener('online',refresh)
   return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh)}
  }
  const es=new EventSource(base+'&stream=1&version='+versionRef.current)
  es.addEventListener('ready',()=>{setLive(true);setOffline(false)})
  es.addEventListener('update',ev=>{
   try{
    const next=JSON.parse((ev as MessageEvent).data) as Data
    if(next.version!==versionRef.current){setData(next);setOffline(false);setError('')}
    setLive(true)
   }catch{}
  })
  es.addEventListener('denied',()=>{es.close();load(base)})
  es.onerror=()=>{setLive(false)}
  let bc:BroadcastChannel|null=null
  if(typeof BroadcastChannel!=='undefined'){
   bc=new BroadcastChannel('cube-hosur-realtime')
   channelRef.current=bc
   bc.onmessage=ev=>{
    if(ev.data?.mode===mode&&ev.data?.version!==versionRef.current)load(base)
   }
  }
  const onVisible=()=>{if(!document.hidden)load(base)}
  document.addEventListener('visibilitychange',onVisible)
  window.addEventListener('online',onVisible)
  return()=>{
   es.close();setLive(false)
   bc?.close();if(channelRef.current===bc)channelRef.current=null
   document.removeEventListener('visibilitychange',onVisible)
   window.removeEventListener('online',onVisible)
  }
 },[data?.demo,data?.me])
 useEffect(()=>{if(dialog){modal.current?.showModal();modal.current?.scrollTo(0,0)}else modal.current?.close()},[dialog])
 function close(){setDialog('');setError('');setSelected('');setStage(testSpecs[0].key);setReportUnit('kL');setInvitation(null)}
 function open(s:string,r?:Row){gen.current++;setError('');setDialog(s);setSelected(r?.id||'');setDrawer(false)}
 function go(s:string){close();setPage(s);setFilter('');setQuery('');setDate('');setDrawer(false);window.scrollTo(0,0)}
 async function signOut(){
  setBusy(true)
  await Promise.allSettled([clientFetch('/api/auth/sign-out',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),clientFetch('/api/local',{method:'DELETE'})])
  sessionStorage.clear();navigateTo('/sign-in')
 }
 if(!data)return <main className="loading"><img width="50" src="/favicon.svg" alt=""/>{error||'Opening project…'}{error&&<div className="actions"><button className="secondary" onClick={()=>load('/api',true)}>Try again</button><button className="secondary" onClick={signOut}><LogOut/>Sign out</button></div>}</main>
 const d=data,people=d.people,me=people.find(u=>u.id===d.me)!,admin=me.role===manager,field=me.role===tech,readonly=me.role===client
 // Sections the manager has switched off are hidden from clients (the server also withholds their data).
 const shows=(k:string)=>!readonly||clientCan(d,k)
 const name=(id:string)=>people.find(u=>u.id===id)?.name||'Project team'
 // Sign-in access for project members: linked by an accepted invitation, invited (pending), or not invited.
 const access=(u:Person)=>d.demo||u.linked===undefined?'':u.linked?'Signed in':d.invites?.[u.id]?'Invited':'Not invited'
 const rows=(kind:string)=>d.records.filter(r=>r.kind===kind)
 const today=d.today,techs=people.filter(u=>u.role===tech&&u.active),shifts=rows('Attendance'),onSite=shifts.filter(r=>!r.out)
 const reports=rows('Report'),tests=rows('Test'),alerts=rows('Alert').filter(r=>r.status!=='Resolved'),pending=rows('Leave').filter(r=>r.status==='Pending')
 const total=(k:string,day=today)=>reports.reduce((sum,r)=>sum+(r.date===day&&r.status!=='Returned'?+r[k]:0),0)
 const inlet=total('input'),treated=total('treated'),last=total('treated',offset(today,-1)),delta=last?100*(treated-last)/last:0
 const focus=d.records.find(r=>r.id===selected)
 const events=d.events.filter(e=>e.by!==me.id),unread=events.filter(e=>e.created>(d.read[me.id]||''))
 const exceptions=rows('Exception'),review=exceptions.filter(r=>r.status==='Pending')
 const active=admin?[...review,...alerts,...pending,...tests.filter(r=>r.status==='Submitted'),...reports.filter(r=>r.status==='Submitted')]:[...alerts,...d.records.filter(r=>r.status==='Returned'&&!d.records.some(x=>x.kind===r.kind&&x.by===r.by&&x.created>r.created&&(r.kind==='Test'?r.sample===x.sample:r.date===x.date)))]
 const list=d.records.filter(r=>r.kind===page)
 const filtered=list.filter(r=>(!date||(r.from?r.from<=date&&r.to>=date:r.date===date))&&(!filter||[r.status,r.stage,r.category].includes(filter))&&[r.id,r.title,r.note,r.work,r.sample,r.point,r.ref,r.stage,r.stream,r.lab,r.results,name(r.by),r.printRef].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const options=Array.from(new Set(list.flatMap(r=>[r.status,r.stage,r.category].filter(Boolean))))
 async function submit(op:string,fd=new FormData(),id=selected){
 if(busy)return
 setBusy(true);setError('');gen.current++
 fd.set('version',String(d.version));fd.set('op',op);fd.set('id',id)
 try{
 const res=await clientFetch(api(d),{method:'POST',headers:{'X-Cube':'1'},body:fd})
 if(res.status===401){navigateTo('/sign-in');return}
 const next=await res.json() as Data&{error:string,invitation?:Invitation}
 if(!res.ok){if(next.error.includes('updates available')||next.error.includes('changed elsewhere')){const fresh=await clientFetch(api(d),{cache:'no-store'});if(fresh.ok){setData(await fresh.json() as Data);throw Error('Records changed. Review your entry and submit again.')}}throw Error(next.error)}
 setData(next);close();setOffline(false);channelRef.current?.postMessage({mode:next.demo?'demo':'project',version:next.version})
 if(next.invitation){setInvitation(next.invitation);if(next.invitation.sent)notify('Invitation emailed to the new member.');else{setDialog('Invitation')}}
 else notify(op==='Raise alert'?'Alert recorded in the project inbox.':op==='Read'?'Notifications read':op==='Approve exception'?'Exception approved and attendance updated.':op==='Decline exception'?'Exception declined.':'Saved to the project register.')
 }catch(e){setError(e instanceof Error?e.message:'Could not save. Try again.')}finally{setBusy(false)}
 }
 function nav(k:string){
 const [label,I]=pages[k],count=k==='Alert'?alerts.length:k==='Leave'?pending.length:0
 return <button key={k} className={page===k?'active':''} onClick={()=>go(k)} title={label}><I size={19}/><span>{label}</span>{count>0&&<b className={k==='Alert'?'hot':''}>{count}</b>}</button>
 }
 function attention(r:Row){
 const I=pages[r.kind==='Exception'?'Attendance':r.kind][1]
 if(r.kind==='Exception')return <button className="task" key={r.id} onClick={()=>open('Details',r)}><Box icon={I} tone={tones[r.kind]}/><span><strong>{r.action} review · {name(r.by)}</strong><small>{outcomeLabels[r.reason]||r.reason}{r.distance?' · '+Math.round(+r.distance)+' m away':''} · {stamp(r.attempted)}</small></span><Status s={r.status}/></button>
 const title=r.kind==='Alert'?r.title:r.kind==='Leave'?'Leave request':r.kind==='Report'?'Daily progress report':r.stage
 const sub=r.kind==='Alert'?r.point+' · '+r.status:r.kind==='Leave'?(field?r.status:name(r.by))+' · '+short(r.from)+' – '+short(r.to):r.kind==='Test'?r.sample+' · '+r.status:name(r.by)+' · '+short(r.date)
 return <button className="task" key={r.id} onClick={()=>open('Details',r)}><Box icon={I} tone={tones[r.kind]}/><span><strong>{title}</strong><small>{sub}</small></span><ChevronRight size={17}/></button>
 }
 function metric(label:string,value:React.ReactNode,icon:Icon,tone:string,desc:React.ReactNode,k:string){
 return <button className="card metric" onClick={()=>go(k)}><span className="row">{label}<Box icon={icon} tone={tone}/></span><b>{value}</b><small>{desc}</small></button>
 }
 function table(rs:Row[],kind:string){
 const headings:Record<string,string[]>={Test:['Sample ID','Test type','Sample date','Recorded by','Status'],Report:['Report date','Submitted by','Grey inlet','Treated','Status'],Leave:['Technician','From','Until','Requested','Status'],Attendance:['Technician','Date','Check-in','Check-out','Status'],Alert:['Incident','Location','Reported by','Raised (IST)','Status'],Document:['Document','Reference','Issue date','Paper copy','Status']}
 return !rs.length?<Empty>No matching records</Empty>:<div className="tablewrap"><table><thead><tr>{headings[kind].map(x=><th key={x}>{x}</th>)}<th/></tr></thead><tbody>{rs.map(r=>{
 const cells:Record<string,string[]>={Test:[r.sample,r.stage,short(r.date,true),name(r.by)],Report:[short(r.date,true),name(r.by),r.input+' kL',r.treated+' kL'],Leave:[name(r.by),short(r.from,true),short(r.to,true),short(r.date,true)],Attendance:[name(r.by),short(r.date,true),time(r.created)+(admin&&r.inVia?' · '+(r.inVia==='GPS'?'GPS '+Math.round(+r.inDist)+' m':'Approved'):''),time(r.out)+(admin&&r.outVia?' · '+(r.outVia==='GPS'?'GPS '+Math.round(+r.outDist)+' m':'Approved'):'')],Alert:[r.title,r.point,name(r.by),stamp(r.created)],Document:[r.title,r.ref,short(r.date,true),r.printRef||'—']}
 return <tr key={r.id} onClick={()=>open('Details',r)}>{cells[kind].map((c,i)=><td key={i} data-label={headings[kind][i]}>{!i?<button className="cell" onClick={()=>open('Details',r)}>{kind==='Test'?<TestTubeDiagonal size={17}/>:kind==='Document'?<FileText size={17}/>:null}{c}</button>:c}</td>)}<td><Status s={r.status}/></td><td><ChevronRight size={16}/></td></tr>
 })}</tbody></table></div>
 }
 function activity(notices=false){const lines=notices?events:d.events;return !lines.length?<Empty>No updates yet</Empty>:lines.map(e=><button className="task" key={e.id} disabled={!e.target} onClick={()=>open('Details',{id:e.target})}><Box icon={pages[e.kind]?.[1]||History} tone={tones[e.kind]}/><span><strong>{e.action} {notices&&e.created>(d.read[me.id]||'')?' •':''}</strong><small>{name(e.by)} · {stamp(e.created)} {e.target?' · '+e.target:''}</small></span>{e.target&&<ChevronRight size={16}/>}</button>)}
 function schedule(){return <div className="schedule">{testSpecs.map(s=>{const count=tests.filter(r=>r.stage===s.key&&r.status!=='Returned').length;const todayHit=s.key==='Physical'&&tests.some(r=>r.stage==='Physical'&&r.date===today&&r.status!=='Returned');return <button className="card" key={s.key} onClick={()=>{setQuery('');setDate('');setFilter(s.key)}}><Box icon={s.lab?Building2:Beaker} tone={s.lab?'purple':'blue'}/><span>{s.key}<small>{s.freq} · {s.key==='Physical'?(todayHit?'Logged today · ': 'Due today · '):''}{count} / {s.target}</small></span></button>})}</div>}
 function queue(){return <section className="card queue"><div className="row"><h2>{admin?'Needs attention':'Open items'} <em>{active.length}</em></h2>{active.length>4&&<button className="link" onClick={()=>open('All items')}>View all</button>}</div>{active.length?active.slice(0,4).map(attention):<Empty>All caught up</Empty>}</section>}
 function home(){return field?<><Punch d={d} me={me} url={api(d)} onData={next=>{setData(next);channelRef.current?.postMessage({mode:next.demo?'demo':'project',version:next.version})}} notify={notify}/><div className="quick">{['Report','Test','Leave','Alert'].map(k=><button key={k} className={'card '+(k==='Alert'?'urgent':'')} onClick={()=>open(verbs[k])}><Box icon={pages[k][1]} tone={tones[k]}/>{verbs[k]}</button>)}</div><div className="middle">{queue()}<section className="card queue"><div className="row"><h2>My recent entries</h2></div>{!d.records.some(r=>r.by===me.id&&r.kind!=='Attendance')&&<Empty>No entries yet</Empty>}{d.records.filter(r=>r.by===me.id&&r.kind!=='Attendance').slice(0,4).map(attention)}</section></div></>:<>
 <div className="metrics">
 {shows('Report')&&metric('Water treated',<>{treated.toLocaleString('en-IN',{maximumFractionDigits:2})} <i>kL</i></>,Droplets,'blue',last?<><strong className={delta>=0?'gain':'loss'}>{delta>=0?'+':''}{delta.toFixed(1)}%</strong> vs yesterday</>:'Today’s reported volume','Report')}
 {shows('Report')&&metric('Recovery rate',inlet?<>{+(treated/inlet*100).toFixed(1)}<i>%</i></>:'—',Waves,'teal',inlet?'Of '+ +inlet.toFixed(2)+' kL grey water inlet':'No inlet recorded','Report')}
 {shows('Attendance')&&metric('Technicians on site',<>{onSite.length}<i> / {techs.length}</i></>,Users,'purple',pending.length?pending.length+' pending leave request'+(pending.length>1?'s':''):'Currently checked in','Attendance')}
 {shows('Alert')&&metric('Active alerts',alerts.length,TriangleAlert,'red',alerts.length?<span className="loss">{alerts.filter(r=>r.status==='Open').length||'None'} awaiting acknowledgement</span>:'No open incidents','Alert')}
 </div>
 <div className="middle">{shows('Report')&&<Chart rows={reports} today={today}/>}{queue()}</div>
 {shows('Test')&&<section className="card register"><div className="row"><h2>Recent water tests</h2><button className="link" onClick={()=>go('Test')}>View all tests</button></div>{table(tests.slice(0,5),'Test')}</section>}
 </>}
 function settings(){return <div className="stack">
 <section className="card content"><div className="row"><h2>Women’s Hostel, Hosur</h2>{admin&&<button className="secondary" onClick={()=>open('Project settings')}>Edit details</button>}</div>
 <dl><dt>Workspace</dt><dd>{d.demo?'Demo · Sample records':'Project records'}</dd><dt>Tender reference</dt><dd>{d.reference||'Not set'}</dd><dt>Project dates</dt><dd>{short(d.start,true)} – {short(d.end,true)}</dd><dt>Planned duration</dt><dd>4–5 months</dd><dt>Time zone</dt><dd>India Standard Time</dd></dl>
 {d.owner&&<button className="primary" onClick={()=>load(d.demo?'/api?mode=project':'/api?mode=demo',true)}>{d.demo?'Open project workspace':'Switch to demo'}</button>}</section>
 {admin&&<section className="card content"><div className="row"><h2>Client dashboard</h2><button className="secondary" onClick={()=>open('Client view')}>Choose sections</button></div>
 <dl>{clientSections.map(([k,label])=><React.Fragment key={k}><dt>{label}</dt><dd>{clientCan(d,k)?'Shown':'Hidden'}</dd></React.Fragment>)}</dl>
 <p>Clients only ever see approved reports, reviewed tests and confirmed attendance times. Hidden sections are removed from the client’s menu and overview, and their records are not sent to clients at all.</p></section>}
 {!readonly&&<section className="card content"><div className="row"><h2>GPS attendance site</h2>{admin&&<button className="secondary" onClick={()=>open('Attendance site')}>{d.site?'Edit site':'Set up site'}</button>}</div>
 {admin?<dl><dt>Status</dt><dd>{d.site?.enabled?'On':d.site?'Off':'Not configured'}{d.site?.demo?' · demo data':''}</dd><dt>Coordinates</dt><dd className="mono">{d.site?d.site.lat.toFixed(6)+', '+d.site.lng.toFixed(6):'Not set'}</dd><dt>Allowed radius</dt><dd>{d.site?d.site.radius+' m':'Not set'}</dd><dt>Accuracy threshold</dt><dd>{d.site?'± '+d.site.accuracy+' m':'Not set'}</dd>{d.site?.updated&&<><dt>Last changed</dt><dd>{stamp(d.site.updated)} · {name(d.site.by||'')}</dd></>}</dl>:<dl><dt>Status</dt><dd>{d.site?.enabled?'On · within '+d.site.radius+' m':'Not set up yet'}</dd></dl>}
 <p>{d.demo?'The demo uses sample coordinates and a 100 m radius for demonstration only.':'GPS check-in stays off until a manager enters the real Hosur site coordinates, radius and accuracy threshold.'} The server checks each reading’s age, accuracy and distance and records accepted punches at server time (IST). Phones share location only when a technician taps Check in or Check out.</p></section>}
 <section className="card content"><h2>Water streams and approval</h2><p>Track grey water from the kitchen and other designated sources separately from toilet flushing wastewater (black water). Only grey water volumes contribute to the treatment chart.</p><p>Log daily site checks, weekly local lab results and a final CSIR Lucknow report. The weekly reminder uses seven days from the last sample, with the first week based on the project start.</p><p><b>Bathing reuse is on hold.</b> Review records document the team’s work. This app cannot authorize bathing reuse. Confirm the applicable criteria, laboratory and written clearance with the responsible authorities.</p></section>
 <section className="card content"><h2>Project access</h2><p>{d.demo?'Use the profile menu to try each role with sample data. The separate project workspace starts empty.':'Access is by invitation only. A project manager adds a member with their email and role; the member receives a single-use link (valid 72 hours) to set a password. Deactivating or removing a member ends their access immediately.'}</p><p>Alerts appear in the project inbox while the app is open. No SMS, phone calls or external messages are sent.</p></section></div>}
 function section(){
 if(page==='Home')return home()
 if(!shows(page))return <section className="card"><Empty>This section is not shared with clients.</Empty></section>
 if(page==='Settings')return settings()
 if(page==='Log')return <section className="card queue">{activity()}</section>
 if(page==='Team'){
  const team=people.filter(u=>{
   const st=!u.active?'Inactive':onSite.some(r=>r.by===u.id)?'On site':'Active'
   return (!filter||[u.role,st].includes(filter))&&[u.name,u.email,u.role,st].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  return <div className="stack"><section className="card register"><div className="tools"><label className="search"><Search size={17}/><input placeholder="Search technicians and team" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Filter team" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All members</option>{[tech,manager,client,'On site','Active','Inactive'].map(s=><option key={s}>{s}</option>)}</select>{(query||filter)&&<button className="link" onClick={()=>go('Team')}>Clear</button>}</div></section>
  <section className="card queue"><div className="row"><h2>Project team</h2><small>{techs.length} active technicians</small></div>{!team.length?<Empty>No matching team members</Empty>:team.map(u=><button className="task" key={u.id} disabled={!admin||u.id==='owner'||u.id===me.id} onClick={()=>open('Member',{id:u.id})}><span className="avatar">{initials(u.name)}</span><span><strong>{u.name}</strong><small>{u.role}{u.email?' · '+u.email:''}</small></span><Status s={!u.active?'Inactive':onSite.some(r=>r.by===u.id)?'On site':access(u)==='Invited'||access(u)==='Not invited'?access(u):'Active'}/>{admin&&u.id!=='owner'&&u.id!==me.id&&<ChevronRight size={17}/>}</button>)}</section></div>
 }
 if(page==='Test')return <TestingPanel demo={d.demo} me={me} people={people} today={today} projectStart={d.start} projectVersion={d.version} legacyTests={tests} onOpenLegacy={r=>open('Details',r)} notify={notify}/>
 return <div className="stack">
 {page==='Alert'&&<div className="notice danger"><ShieldAlert/>In-app alerts only. Follow the site’s emergency contact procedure for immediate help.</div>}
 {page==='Document'&&<div className="notice"><FolderOpen/>Register paper documents by reference and location, or upload a scan. Open a record to log a printed copy.</div>}
 {page==='Attendance'&&field&&<Punch d={d} me={me} url={api(d)} onData={next=>{setData(next);channelRef.current?.postMessage({mode:next.demo?'demo':'project',version:next.version})}} notify={notify}/>}
 {page==='Attendance'&&!readonly&&(admin||exceptions.length>0)&&<section className="card queue exceptions"><div className="row"><h2>{admin?'Pending exceptions':'My review requests'} <em>{admin?review.length:exceptions.length}</em></h2><small>{admin?'Approve or decline with a reason. Pending requests do not change shift status.':'Requests your manager has not approved do not count as attendance.'}</small></div>{(admin?review:exceptions.slice(0,5)).map(attention)}{admin&&!review.length&&<Empty>No exceptions waiting for review</Empty>}{admin&&exceptions.some(r=>r.status!=='Pending')&&<button className="link" onClick={()=>open('Exception history')}>Review history</button>}</section>}
 <section className="card register"><div className="tools"><label className="search"><Search size={17}/><input placeholder="Search records" value={query} onChange={e=>setQuery(e.target.value)}/></label><input aria-label="Filter by date" type="date" value={date} onChange={e=>setDate(e.target.value)}/><select aria-label="Filter records" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All records</option>{Array.from(new Set([...options,filter].filter(Boolean))).map(s=><option key={s}>{s}</option>)}</select>{(date||query||filter)&&<button className="link" onClick={()=>go(page)}>Clear</button>}{!isNativeApp()&&<button className="secondary" onClick={()=>window.print()}><Printer/>Print</button>}</div>{table(filtered,page)}</section>
 {page==='Document'&&<section className="card queue"><div className="row"><h2>Printed copy register</h2></div>{d.records.some(r=>r.printRef)?d.events.filter(e=>e.action.startsWith('Register print · ')).map(e=><button key={e.id} className="task" onClick={()=>open('Details',{id:e.target})}><Box icon={Printer}/><span><strong>{e.action.slice(17)}</strong><small>{e.target} · {name(e.by)} · {stamp(e.created)}</small></span></button>):<Empty>No printed copies recorded</Empty>}</section>}</div>
 }
 function details(r:Row){
 const fields:Row=r.kind==='Exception'?{by:'Technician',action:'Requested action',attempted:'Attempted (IST)',reason:'Why it was not verified',distance:'Distance from site (m)',accuracy:'Reported accuracy (± m)',lat:'Latitude',lng:'Longitude',note:'Technician note',created:'Requested (IST)',reviewer:'Decision by',reviewed:'Decided (IST)',response:'Decision reason',result:'Attendance record'}:{date:'Record date',by:'Recorded by',created:'Logged (IST)',out:'Check-out',inVia:'Check-in verified by',inDist:'Check-in distance (m)',inAcc:'Check-in accuracy (± m)',outVia:'Check-out verified by',outDist:'Check-out distance (m)',outAcc:'Check-out accuracy (± m)',exception:'Check-in exception',outException:'Check-out exception',title:'Title',ref:'Reference',category:'Category',from:'From',to:'Until',stage:'Test type',sample:'Sample ID',lab:'Laboratory',stream:'Water stream',point:'Location',results:'Measurements',input:'Grey inlet (kL)',treated:'Treated (kL)',black:'Black water (kL)',waterLevel:'Water level (L)',work:'Work completed',note:r.kind==='Document'?'Filing details':'Notes',ack:'Acknowledged',ackBy:'Acknowledged by',reviewer:'Decision by',reviewed:'Updated',response:'Decision notes',printRef:'Latest paper copy',printer:'Registered by',printed:'Print registered'}
 const actions:Row={Pending:'Reject|Approve',Submitted:r.kind==='Test'?'Return|Mark reviewed':'Return|Approve',Open:'Acknowledge',Acknowledged:'Resolve'}
 const print=['Document','Report','Test'].includes(r.kind)
 return <><div className="row"><small>{r.id}</small><Status s={r.status}/></div><dl>{Object.entries(fields).filter(([k])=>r[k]).map(([k,v])=><React.Fragment key={k}><dt>{v}</dt><dd>{['reviewer','by','printer','ackBy'].includes(k)?name(r[k]):k==='reason'?outcomeLabels[r[k]]||r[k]:['created','reviewed','out','printed','ack','attempted'].includes(k)?stamp(r[k]):['from','to','date'].includes(k)?short(r[k],true):r[k]}</dd></React.Fragment>)}</dl>
 {r.filename&&<PrivateDownload href={api(d)+'&file='+r.id} filename={r.filename}><Download size={16}/>{r.filename}</PrivateDownload>}
 {!readonly&&<AttendancePhotos record={r} url={api(d)}/>}
 {r.kind==='Test'&&<div className="notice"><LockKeyhole/>Bathing reuse on hold</div>}
 <div className="actions">{print&&!isNativeApp()&&<button className="secondary" onClick={()=>window.print()}><Printer/>Print</button>}{print&&admin&&<button className="secondary" onClick={()=>open('Register print',r)}>Register print</button>}
 {admin&&r.kind==='Exception'&&r.status==='Pending'&&<><button className="secondary" onClick={()=>open('Decline exception',r)}>Decline</button><button className="primary" onClick={()=>open('Approve exception',r)}>Approve</button></>}{admin&&r.kind==='Exception'&&r.lat&&<a className="link" href={'https://www.openstreetmap.org/?mlat='+r.lat+'&mlon='+r.lng+'#map=18/'+r.lat+'/'+r.lng} target="_blank" rel="noreferrer noopener"><MapPin size={16}/>Open in map</a>}
 {admin&&r.kind!=='Exception'&&actions[r.status]?.split('|').map(s=><button key={s} className={['Reject','Return'].includes(s)?'secondary':'primary'} onClick={()=>open(s,r)}>{s}</button>)}{field&&r.kind==='Attendance'&&!r.out&&<button className="primary" onClick={()=>go('Attendance')}>Go to check out</button>}{field&&r.status==='Returned'&&<button className="primary" onClick={()=>{open(verbs[r.kind],r);if(r.stage)setStage(r.stage)}}>Resubmit</button>}</div></>
 }
 function form(){
 function input(key:string,label:string,type='text',value='',required=true,placeholder=''){
 const props={name:key,required,defaultValue:focus?.status==='Returned'&&focus[key]?focus[key]:value,placeholder}
 return <label>{label}{type==='area'?<textarea rows={3} maxLength={2000} {...props}/>:<input {...props} type={type} maxLength={200} min={type==='number'&&key!=='siteLat'&&key!=='siteLng'?0:key==='from'||key==='to'?today:undefined} step={type==='number'?'any':undefined} max={key==='date'?today:undefined}/>}</label>
 }
 function choice(k:string,label:string,items:string[],value=''){
 return <label>{label}<select name={k} defaultValue={value||focus?.[k]||items[0]} onChange={e=>{if(k==='stage')setStage(e.target.value)}}>{items.map(v=><option key={v}>{v}</option>)}</select></label>
 }
 const spec=testSpecs.find(s=>s.key===stage)
 const needsLab=spec?spec.lab:stage!==daily
 const member=people.find(u=>u.id===selected)
 const notes=input('note','Notes (optional)','area','',false)
 const file=<label>Attachment · PDF, JPG or PNG up to 4 MB<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg" required={dialog==='Log test'&&needsLab}/></label>
 const desc:Row={Deactivate:'Suspend access for '+name(selected)+'? Their records will be retained.',Reactivate:'Restore access for '+name(selected)+'?','Delete member':'Permanently remove '+name(selected)+' from the team? Members with existing project records cannot be deleted and should be deactivated instead.'}
 const contents=()=>{
 switch(dialog){
 case 'Project settings':return <>{input('reference','Tender reference','text',d.reference)}{input('start','Project start','date',d.start)}{input('end','Target completion','date',d.end)}</>
 case 'Add member':return <>{input('name','Full name')}{input('email','Sign-in email','email')}{choice('role','Role',[tech,client,manager])}<small>{d.demo?'Demo member only. Use the profile menu to switch roles.':d.mail?'An invitation email with a single-use link (valid for 72 hours) will be sent to this address.':'Email is not configured on the server. You will get a single-use invitation link to share securely.'}</small></>
 case 'Edit member':return <>{input('name','Full name','text',member?.name||'')}{input('email','Sign-in email','email',member?.email||'')}{choice('role','Role',[tech,client,manager],member?.role||tech)}<small>Changing the sign-in email signs the member out and requires a new invitation. Role changes apply on their next request.</small></>
 case 'Client view':return <><small>Choose which sections clients can see. Changes apply to signed-in clients straight away.</small>{clientSections.map(([k,label])=><label key={k} className="check"><input type="checkbox" name={'show'+k} value="1" defaultChecked={clientCan(d,k)}/> {label}</label>)}</>
 case 'Attendance site':{const st=d.site;return <>{d.demo&&<div className="notice">Demo workspace · sample coordinates with a 100 m radius. Never copy these into the project workspace.</div>}<small>Enter the Hosur site coordinates in decimal degrees (for example from a map app at the site entrance). Location is only checked when a technician checks in or out.</small><div className="pair">{input('siteLat','Latitude','number',st&&st.lat?String(st.lat):'',true,'12.7409')}{input('siteLng','Longitude','number',st&&st.lng?String(st.lng):'',true,'77.8253')}</div><div className="pair">{input('radius','Allowed radius (m)','number',st?.radius?String(st.radius):'')}{input('siteAccuracy','Accuracy threshold (± m)','number',st?.accuracy?String(st.accuracy):'')}</div><label className="check"><input type="checkbox" name="enabled" value="1" defaultChecked={st?.enabled}/> Enable GPS attendance for technicians</label><small>Radius 20–2,000 m. Readings less precise than the accuracy threshold are refused.</small></>}
 case 'Approve exception':case 'Decline exception':return <><p>{dialog==='Approve exception'?'Approve':'Decline'} the {focus?.action.toLowerCase()} request from {name(focus?.by||'')} for {stamp(focus?.attempted||'')} IST?</p><small>{dialog==='Approve exception'?(focus?.action==='Check in'?'A shift starting at the attempted time will be recorded.':'The open shift will close at the attempted time.'):'No attendance will be recorded. The technician will see your reason.'}</small>{input('note','Reason (recorded with your name and the time)','area')}</>
 case 'Register print':return <>{input('printRef','Copy number and physical file location')}<small>Register an actual printed copy. The activity log retains previous entries.</small></>
 case 'Register document':return <>{input('title','Document title')}{input('ref','Document or tender reference')}{choice('category','Document type',['Government tender','Work order','Inspection record','Laboratory certificate','Official correspondence','Signed report','Other'])}{input('date','Issue date','date',today)}{input('note','Paper file location or filing notes','area','',false)}{file}</>
 case 'Request leave':return <><div className="pair">{input('from','From','date',today)}{input('to','Until','date',today)}</div>{input('note','Reason','area')}</>
 case 'Raise alert':return <><div className="notice danger">In-app only. Follow the site’s emergency contact procedure for immediate help.</div>{input('title','Incident title')}{input('point','Location')}{input('note','What happened?','area')}</>
 case 'Daily report':return <>{input('date','Work date','date',today)}<small>Enter only the volumes for your shift to avoid double counting.</small><label>Volume unit<select value={reportUnit} onChange={e=>setReportUnit(e.target.value as 'kL'|'L')}><option value="kL">Kilolitres (kL)</option><option value="L">Litres (L) — auto-converted to kL</option></select></label><div className="pair">{input('input',`Grey inlet (${reportUnit})`,'number')}{input('treated',`Treated (${reportUnit})`,'number')}</div><div className="pair">{input('black',`Black water, separate (${reportUnit})`,'number')}{input('waterLevel','Water level (L) · optional','number','',false)}</div>{input('work','Work completed','area')}{notes}{file}</>
 case 'Log test':{const cats=spec?[...testSpecs.map(s=>s.key)]:[...testSpecs.map(s=>s.key),stage];return <>{choice('stage','Test category (BIS 10500:2012)',cats)}{spec&&<small>{spec.freq} · Target: {spec.target} samples</small>}<div className="pair">{input('sample','Sample ID')}{input('date','Sample date','date',today)}</div>{choice('stream','Water stream',['Treated grey water','Grey water inlet'])}{input('point','Sampling point')}{needsLab&&input('lab','Laboratory name','text',stage===finalLab?'CSIR · Lucknow':'')}{spec?<div className="stack">{spec.params.map((p,i)=><label key={stage+i}>{p}<input name={'param_'+i} type="text" maxLength={200} required={stage!=='Dermal & Toxicology'} placeholder={'Enter '+p.split(' (')[0]+' reading'}/></label>)}</div>:input('results','Parameters, readings and units','area','',true,'Enter the measured values and units from the test.')}{needsLab&&<small>Attach the laboratory report for this sample.</small>}{file}</>}
 default:return desc[dialog]?<p>{desc[dialog]}</p>:<><p>{dialog} · {focus?.title||focus?.sample||focus?.id}</p>{dialog==='Mark reviewed'&&<small>Reviewing this record does not authorize bathing reuse.</small>}{['Resolve','Reject','Return'].includes(dialog)?input('note',dialog==='Resolve'?'Resolution and follow-up':'Reason','area'):notes}</>
 }}
 return <form key={dialog} onSubmit={e=>{e.preventDefault();const fd=new FormData(e.currentTarget);if(dialog==='Daily report'&&reportUnit==='L'){for(const k of ['input','treated','black']){const v=Number(fd.get(k));if(Number.isFinite(v))fd.set(k,String(v/1000))}}if(dialog==='Log test'&&spec){const vals=spec.params.map((p,i)=>{const v=String(fd.get('param_'+i)||'').trim();fd.delete('param_'+i);return v?p+': '+v:''}).filter(Boolean);if(!vals.length){setError('Enter at least one parameter reading.');return}fd.set('results',vals.join(' · '))}submit(dialog,fd)}}>{contents()}<div className="actions"><button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button><button className={['Raise alert','Reject','Deactivate','Delete member','Decline exception'].includes(dialog)?'primary redbtn':'primary'} disabled={busy}>{busy?'Saving…':dialog==='Daily report'?'Submit report':dialog==='Project settings'?'Save details':dialog==='Attendance site'?'Save site settings':dialog==='Client view'?'Save client view':dialog==='Approve exception'?'Approve':dialog==='Decline exception'?'Decline':dialog}</button></div></form>
 }
 function menu(){
 if(dialog==='Details')return focus?details(focus):<p>Record unavailable.</p>
 if(dialog==='Member'){
  const u=people.find(x=>x.id===selected)
  if(!u)return <p>Member unavailable.</p>
  const st=!u.active?'Inactive':onSite.some(r=>r.by===u.id)?'On site':'Active'
  const count=d.records.filter(r=>r.by===u.id).length
  return <><div className="row"><small>{u.role}</small><Status s={st}/></div><dl><dt>Full name</dt><dd>{u.name}</dd><dt>Sign-in email</dt><dd>{u.email||'Not set'}</dd>{access(u)&&<><dt>Sign-in access</dt><dd>{access(u)}{d.invites?.[u.id]&&!u.linked?' · link expires '+stamp(d.invites[u.id]):''}</dd></>}<dt>Project entries</dt><dd>{count}</dd></dl><div className="actions">{!d.demo&&u.active&&u.email&&u.linked===false&&<button className="primary" disabled={busy} onClick={()=>submit('Send invitation',new FormData(),u.id)}><UserPlus/>{d.invites?.[u.id]?'Resend invitation':'Send invitation'}</button>}<button className="secondary" onClick={()=>open('Edit member',{id:u.id})}>Edit</button><button className="secondary" onClick={()=>open(u.active?'Deactivate':'Reactivate',{id:u.id})}>{u.active?'Deactivate':'Reactivate'}</button>{!count&&<button className="primary redbtn" onClick={()=>open('Delete member',{id:u.id})}>Delete</button>}</div></>
 }
 if(dialog==='All items')return active.map(attention)
 if(dialog==='Invitation')return <div className="invitebox">{invitation?.error?<div className="notice danger">{invitation.error}</div>:<><p>Email is not configured on this server, so no message was sent. Share this single-use link privately with the new member. It expires {invitation?.expires?stamp(invitation.expires):'in 72 hours'} IST.</p><input readOnly value={invitation?.link||''} onFocus={e=>e.currentTarget.select()} aria-label="Invitation link"/><div className="actions"><button className="primary" onClick={()=>{void navigator.clipboard?.writeText(invitation?.link||'').then(()=>notify('Invitation link copied.'))}}>Copy link</button></div></>}</div>
 if(dialog==='Exception history')return rows('Exception').filter(r=>r.status!=='Pending').map(attention)
 if(dialog==='Notifications')return <>{unread.length>0&&<button className="link" onClick={()=>submit('Read')}>Mark all as read</button>}{activity(true)}</>
 if(dialog==='Account')return <><p>{me.name} · {me.role}</p><button className="secondary wide" disabled={busy} onClick={signOut}><LogOut/>Sign out</button>{d.demo&&<><small>Preview the workflow with sample data</small>{people.filter(u=>u.active).map(u=><button key={u.id} className="task" onClick={()=>load('/api?mode=demo&role='+u.id,true)}><span className="avatar">{initials(u.name)}</span><span><strong>{u.name}</strong><small>{u.role}</small></span>{u.id===me.id&&<Check/>}</button>)}</>}{d.owner&&<button className="secondary wide" onClick={()=>load(d.demo?'/api?mode=project':'/api?mode=demo',true)}>{d.demo?'Open project workspace':'Switch to demo'}</button>}</>
 if(dialog==='New entry')return Object.keys(verbs).filter(k=>k!=='Leave').map(k=><button className="task" key={k} onClick={()=>open(verbs[k])}><Box icon={pages[k][1]} tone={tones[k]}/><strong>{verbs[k]}</strong><ChevronRight size={17}/></button>)
 return form()
 }
 const title=page==='Home'?field?'My shift':'Project overview':pages[page][0]
 const verb=page==='Home'?(field?'':'New entry'):page==='Test'?'':verbs[page]
 const printTitle=<div className="printonly"><b>CUBE IITM · Women’s Hostel, Hosur</b><p>{d.reference} · {d.demo?'DEMO DATA · ':''}{short(today,true)} · Bathing reuse on hold</p></div>
 return <div className={'shell '+(collapse?'compact ':'')+(drawer?'show':'')}>
 {drawer&&<button className="shade" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
 <aside><div className="brand"><svg viewBox="0 0 44 48" width="39" fill="none"><path d="M22 2 41 13 22 24 3 13Z" fill="#63c5ff"/><path d="M3 16 20.5 26 20.5 46 3 36Z" fill="#3488ff"/><path d="M23.5 26 41 16 41 36 23.5 46Z" fill="#e7f5ff"/><path d="M3 24 20.5 34M23.5 34 41 24" stroke="#11264a" strokeWidth="3"/></svg><span>CUBE<small>IIT MADRAS</small></span><button aria-label="Close menu" onClick={()=>setDrawer(false)}><X/></button></div>
 <nav><h4>Operations</h4>{['Home','Test','Report','Alert'].filter(shows).map(nav)}{(shows('Attendance')||!readonly||shows('Team'))&&<h4>Workforce</h4>}{shows('Attendance')&&nav('Attendance')}{!readonly&&nav('Leave')}{!field&&shows('Team')&&nav('Team')}<h4>Project</h4>{!field&&shows('Document')&&nav('Document')}{shows('Log')&&nav('Log')}{nav('Settings')}</nav>
 <div className="asidebottom"><button onClick={()=>go('Settings')}><LockKeyhole size={17}/><span>Bathing reuse<small>On hold</small></span></button>
 <svg viewBox="0 0 240 70" preserveAspectRatio="none">{Array.from({length:11},(_,i)=><path key={i} d={'M-10 '+(14+i*4)+' Q60 '+(72+i*2)+' 130 '+(32+i*4)+' T260 '+(18+i*4)} fill="none" stroke="#5074b2" strokeOpacity=".45"/>)}</svg></div></aside>
 <main><header><button aria-label="Toggle navigation" className="icon desktop" onClick={()=>setCollapse(!collapse)}><PanelLeft/></button><button className="icon mobile" aria-label="Open menu" onClick={()=>setDrawer(true)}><Menu/></button><span className="divider"/><b>Water management</b>{d.demo&&<button className="demo" onClick={()=>open('Account')}>Demo</button>}<span className={live||isNativeApp()&&!offline?'pill teal':'pill muted'} title={isNativeApp()?'Updates every 15 seconds while the app is open':live?'Real-time updates active':'Reconnecting live stream'}>{isNativeApp()?(offline?'Offline':'Online'):live?'Live':'Syncing'}</span><div className="space"/><button className="icon bell" aria-label="Notifications" onClick={()=>open('Notifications')}><Bell/>{unread.length>0&&<i/>}</button><span className="divider"/><button className="profile" title="Account and roles" aria-label="Account and roles" onClick={()=>open('Account')}><span className="avatar">{initials(me.name)}</span><span>{me.name}<small>{me.role}</small></span><ChevronDown size={15}/></button></header>
 <article>{printTitle}<div className="intro"><div><h1>{title}</h1><div className="meta"><MapPin size={16}/>Women’s Hostel, Hosur</div></div><div className="right"><span className="today"><CalendarDays size={17}/>{short(today,true)}</span>{!readonly&&verb&&!(admin&&page==='Leave')&&<button className={'primary '+(verb==='Raise alert'?'redbtn':'')} onClick={()=>open(verb)}>{verb==='Raise alert'?<TriangleAlert/>:<Plus/>}{verb}</button>}</div></div>
 {(!dialog&&error||offline)&&<div className="notice danger">{error||'Connection lost. Displaying previous records.'}<button className="link" onClick={()=>load(api(d))}>Refresh</button></div>}
 {section()}</article></main>
 <dialog ref={modal} onCancel={e=>{e.preventDefault();if(!busy)close()}} onClick={e=>{if(e.target===modal.current&&!busy)close()}}>
 {dialog&&<div className="inside">{printTitle}<div className="row"><h2>{dialog==='Details'?labels[focus?.kind||'']||'Record':dialog==='Account'&&d.demo?'Switch demo role':dialog}</h2><button className="icon" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>{menu()}{error&&<div role="alert" className="notice danger">{error}</div>}</div>}</dialog>
 {toast&&<div className="toast" role="status"><CircleCheck size={18}/>{toast}</div>}
 </div>
}
