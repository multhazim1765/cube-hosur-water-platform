import {identify,type Identity} from '../../lib/access'
import {appUrl} from '../../lib/auth'
import {mailConfigured,sendMail} from '../../lib/mail'
import {allowed,seed,dateKey,change,requireThat,ProjectInputError,parseFix,assessFix,punch,requestReview,outcomeLabels,manager,type Row,type Person,type Project} from '../model'
import {ensureProject,readProject,readVersion,saveProject,readAttachment,readAttendanceRequest,insertAttendanceRequest,createInvitation,revokeInvitations,revokeUserSessions,pendingInvitations,invitationHours,type AttendanceRequest} from '../../db'
import {addSubscriber,notifySubscribers,removeSubscriber} from '../../lib/realtime'
import {attendancePhoto} from '../../lib/attendance-photo'
export const dynamic="force-dynamic"
export const runtime="nodejs"
const headers={'Cache-Control':'private, no-store'}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
class AccessError extends Error{constructor(message:string,public status=403){super(message)}}

/** Finds the caller's active membership. Local identity is the project owner; everyone else must be linked by invitation. */
function member(p:Project,identity:Identity,demo:boolean,role:string|null){
 if(demo)return p.people.find(x=>x.id===(role||'owner'))
 return identity.local?p.people[0]:p.people.find(x=>x.uid===identity.userId)
}
async function open(name:string,identity:Identity){
 const current=await readProject(name)
 if(current)return current
 // The project workspace is created by `npm run auth:bootstrap`, or on first local-access visit.
 if(name==='project'&&!identity.local)throw new AccessError('This workspace has not been set up yet. Ask the administrator to run the manager bootstrap.')
 await ensureProject(name,seed(identity.local?'local':identity.userId,identity.email,name==='demo'))
 const created=await readProject(name)
 if(!created)throw new Error('Workspace could not be initialized.')
 return created
}
type Context={identity:Identity,name:string,demo:boolean,owner:boolean,personId:string}
/** Re-reads the workspace and the caller's membership; throws if access was removed. */
async function context(req:Request):Promise<Context&{p:Project,v:number,person:Person}>{
 const identity=await identify(req.headers)
 if(!identity)throw new AccessError('Please sign in to open this project.',401)
 const params=new URL(req.url).searchParams
 const workspace=await open('project',identity)
 const owner=identity.local||workspace.p.people[0]?.uid===identity.userId
 // Signed-in managers land in the project workspace; the local shortcut lands in the demo.
 const mode=params.get('mode'),demo=owner&&(mode==='demo'||(identity.local&&mode!=='project')),name=demo?'demo':'project'
 const current=demo?await open(name,identity):workspace
 const person=member(current.p,identity,demo,params.get('role'))
 if(!person||!person.active)throw new AccessError('Access unavailable. Ask your project manager to check your team membership.')
 return {identity,name,demo,owner,personId:person.id,p:current.p,v:current.v,person}
}
async function view(c:Context,p:Project,v:number,person:Person){
 const data=allowed(p,person)
 const extra=person.role===manager&&!c.demo?{invites:await pendingInvitations(c.name).catch(()=>({})),mail:mailConfigured()}:{}
 return {...data,...extra,me:person.id,owner:c.owner,demo:c.demo,today:dateKey(),serverTime:new Date().toISOString(),version:v}
}
/** Sends (or re-sends) an invitation to a project member who has not linked an account yet. */
async function invite(c:Context,person:Person,by:Person){
 requireThat(!c.demo,'Demo members cannot be invited. Use the project workspace.')
 requireThat(person.active&&person.email&&!person.uid,'This member already has access or has no email address.')
 const {token,expires}=await createInvitation({project:c.name,personId:person.id,email:person.email,role:person.role,invitedBy:by.id})
 const link=`${appUrl}/invite?token=${encodeURIComponent(token)}`
 if(!mailConfigured())return {sent:false,link,expires:expires.toISOString()}
 try{
  await sendMail(person.email,'You are invited to CUBE Hosur Water Management',
   `${by.name} invited you to the Hosur women’s hostel water management project as ${person.role}.\n\nOpen this link within ${invitationHours} hours to set your password and sign in. It can be used once:\n${link}\n\nIf you were not expecting this, you can ignore this email.`)
  return {sent:true,expires:expires.toISOString()}
 }catch(e){
  console.error('Invitation email failed',e instanceof Error?e.message:e)
  throw new ProjectInputError('The invitation was created but the email could not be sent. Check the email settings and use Resend invitation.')
 }
}
/** Saves with optimistic retries for actions that must not depend on the client's cached version. */
async function retrying<T>(name:string,step:(p:Project,v:number)=>Promise<{result:T,attachment?:Parameters<typeof saveProject>[3],extra?:Parameters<typeof saveProject>[4]}|{result:T,skip:true}>){
 for(let attempt=0;attempt<5;attempt++){
  const current=await readProject(name)
  if(!current)throw new Error('Workspace missing.')
  const out=await step(current.p,current.v)
  if('skip' in out)return out.result
  if(await saveProject(name,current.v,current.p,out.attachment,out.extra)){notifySubscribers(name);return out.result}
 }
 throw new ProjectInputError('The project is busy. Please try again.')
}
const isDuplicate=(e:unknown)=>typeof e==='object'&&e!==null&&'code' in e&&(e as {code:string}).code==='ER_DUP_ENTRY'

/** GPS check in / check out. Idempotent per client request id; uses server time for accepted punches. */
async function attendance(c:Context,f:Row,fd:FormData){
 const action=f.action as 'Check in'|'Check out'
 requireThat(action==='Check in'||action==='Check out','Unknown attendance action.')
 requireThat(uuid.test(f.requestId||''),'Attendance request is missing its id. Refresh and try again.')
 const previous=async()=>{
  const prior=await readAttendanceRequest(f.requestId)
  if(!prior)return undefined
  requireThat(prior.project===c.name&&prior.personId===c.personId&&prior.action===action,'This attendance request id was already used.')
  return {...prior.response,duplicate:true}
 }
 const prior=await previous()
 if(prior)return prior
 const fix=parseFix(f)
 const photo=await attendancePhoto(fd,c.name)
 try{
  return await retrying(c.name,async p=>{
   const me=p.people.find(x=>x.id===c.personId)
   if(!me||!me.active)throw new AccessError('Access unavailable. Ask your project manager to check your team membership.')
   const now=Date.now(),serverTime=new Date(now),site=p.site
   const a=assessFix(site,fix,now)
   const base:AttendanceRequest={requestId:f.requestId,project:c.name,personId:me.id,action,outcome:a.outcome,lat:fix.lat,lng:fix.lng,accuracy:Math.round(fix.accuracy*10)/10,distance:a.distance,age:a.age,serverTime,response:{}}
   const summary={requestId:f.requestId,action,attemptedAt:serverTime.toISOString(),distance:a.distance,accuracy:Math.round(fix.accuracy),radius:site?.radius,limit:site?.accuracy}
   if(a.outcome!=='accepted'){
    const response={...summary,outcome:a.outcome,message:a.outcome==='not_configured'?'GPS attendance is not set up for this site yet. Ask your project manager to configure the site location.':outcomeLabels[a.outcome]+'.'}
    await insertAttendanceRequest({...base,response})
    return {result:response,skip:true as const}
   }
   let record:Row
   try{record=punch(p,me,action,{distance:a.distance!,accuracy:fix.accuracy},now)}
   catch(e){
    if(!(e instanceof ProjectInputError))throw e
    const response={...summary,outcome:'rejected',message:e.message}
    await insertAttendanceRequest({...base,outcome:'rejected',response})
    return {result:response,skip:true as const}
   }
   const response={...summary,outcome:'accepted',recordId:record.id,at:serverTime.toISOString(),message:action==='Check in'?'Checked in.':'Checked out.'}
   const side=action==='Check in'?'in':'out'
   record[side+'Photo']=photo.key;record[side+'PhotoAt']=photo.at
   return {result:response,attachment:photo,extra:conn=>insertAttendanceRequest({...base,recordId:record.id,response},conn)}
  })
 }catch(e){
  // A concurrent retry with the same request id won the race: return its stored outcome.
  if(isDuplicate(e)){const again=await previous();if(again)return again}
  throw e
 }
}
/** Pending manager review for an attempt that could not be verified. Never changes the shift itself. */
async function review(c:Context,f:Row,fd:FormData){
 const action=f.action as 'Check in'|'Check out'
 requireThat(action==='Check in'||action==='Check out','Unknown attendance action.')
 let attempt:Parameters<typeof requestReview>[2]
 if(f.requestId){
  const prior=await readAttendanceRequest(f.requestId)
  requireThat(prior&&prior.project===c.name&&prior.personId===c.personId&&prior.action===action,'Attempt not found. Try again.')
  requireThat(['outside','low_accuracy'].includes(prior.outcome),'Only attempts outside the site or with low accuracy can be reviewed. Retry instead.')
  attempt={action,reason:prior.outcome,attempted:prior.serverTime.toISOString(),requestId:prior.requestId,distance:prior.distance,accuracy:prior.accuracy,lat:prior.lat,lng:prior.lng}
 }else{
  requireThat(['denied','unavailable'].includes(f.reason),'Choose why location could not be checked.')
  attempt={action,reason:f.reason,attempted:new Date().toISOString()}
 }
 const photo=await attendancePhoto(fd,c.name)
 return retrying(c.name,async p=>{
  const me=p.people.find(x=>x.id===c.personId)
  if(!me||!me.active)throw new AccessError('Access unavailable. Ask your project manager to check your team membership.')
  const r=requestReview(p,me,attempt,f.note||'')
  r.photo=photo.key;r.photoAt=photo.at
  return {result:{outcome:'review',recordId:r.id,message:'Sent to your project manager for review. Your shift status has not changed.'},attachment:photo}
 })
}

async function handle(req:Request){
 const c=await context(req)
 const {name,demo}=c
 const {p,person}=c
 let {v}=c
 const params=new URL(req.url).searchParams
 if(req.method==='POST'){
  requireThat(req.headers.get('X-Cube')==='1','Unsupported request.')
  const origin=req.headers.get('origin')
  if(origin&&new URL(origin).host!==req.headers.get('host'))throw new AccessError('Cross-site request refused.')
  const fd=await req.formData().catch(()=>{throw new ProjectInputError('Invalid form data.')})
  const f:Row=Object.create(null),file:Row={}
  for(const [k,value] of fd.entries())if(typeof value==='string')f[k]=value
  // Location is accepted only on attendance actions.
  if(f.op!=='Attendance punch'&&f.op!=='Attendance review'){delete f.lat;delete f.lng;delete f.accuracy;delete f.fixedAt}
  if(f.op==='Attendance punch'||f.op==='Attendance review'){
   const result=f.op==='Attendance punch'?await attendance(c,f,fd):await review(c,f,fd)
   const fresh=await readProject(name)
   const me=fresh?.p.people.find(x=>x.id===person.id)
   return Response.json({result,...(fresh&&me?await view(c,fresh.p,fresh.v,me):{})},{headers})
  }
  requireThat(Number(fd.get('version'))===v,'New updates available. Close this form and refresh before retrying.')
  if(f.op==='Send invitation'){
   requireThat(person.role===manager,'Action unavailable for this role or record status.')
   const target=p.people.find(x=>x.id===f.id)
   requireThat(target,'Member unavailable.')
   const invitation=await invite(c,target,person)
   return Response.json({invitation,...await view(c,p,v,person)},{headers})
  }
  const upload=fd.get('file')
  if(upload&&typeof upload!=='string'&&upload.size){
   requireThat(['Register document','Log test','Daily report'].includes(f.op),'Attachment unavailable.')
   requireThat(upload.size<=8*1024*1024&&['image/jpeg','image/png','application/pdf'].includes(upload.type),'Attach a PDF, JPG or PNG up to 8 MB.')
   file.key=name+'/'+crypto.randomUUID()
   file.filename=upload.name.slice(0,150)
  }
  const target=p.people.find(x=>x.id===f.id)
  const before=target&&{uid:target.uid,email:target.email,active:target.active,role:target.role}
  const count=p.people.length
  change(p,person,f,file)
  const attachment=file.key&&upload&&typeof upload!=='string'
   ? {key:file.key,content:Buffer.from(await upload.arrayBuffer())}
   : undefined
  requireThat(await saveProject(name,v,p,attachment),'Project changed elsewhere. Refresh and try again.')
  v++
  notifySubscribers(name)
  let invitation
  if(!demo){
   // Membership changes: revoke stale invitations and sessions so access follows the team list.
   if(before&&target&&(f.op==='Delete member'||f.op==='Deactivate'||before.email!==target.email||before.role!==target.role)){
    await revokeInvitations(name,target.id)
    if(before.uid&&(f.op==='Delete member'||f.op==='Deactivate'||before.email!==target.email))await revokeUserSessions(before.uid)
   }
   if(f.op==='Add member'&&p.people.length>count){
    try{invitation=await invite(c,p.people[p.people.length-1],person)}
    catch(e){invitation={sent:false,error:e instanceof Error?e.message:'Invitation failed.'}}
   }
  }
  return Response.json({...(invitation?{invitation}:{}),...await view(c,p,v,person)},{headers})
 }
 if(req.method==='GET'&&params.get('stream')==='1'){
  let lastVersion=Number(params.get('version'))||0
  const enc=new TextEncoder()
  let closed=false
  let pollTimer:ReturnType<typeof setInterval>|undefined
  let pingTimer:ReturnType<typeof setInterval>|undefined
  let maxTimer:ReturnType<typeof setTimeout>|undefined
  let wakeListener:(()=>void)|undefined
  let onAbort:(()=>void)|undefined
  let lastAuth=Date.now()
  const cleanup=()=>{
   closed=true
   if(pollTimer)clearInterval(pollTimer)
   if(pingTimer)clearInterval(pingTimer)
   if(maxTimer)clearTimeout(maxTimer)
   if(wakeListener)removeSubscriber(name,wakeListener)
   if(onAbort)req.signal.removeEventListener('abort',onAbort)
  }
  const stream=new ReadableStream({
   async start(controller){
    const close=()=>{
     if(closed)return
     cleanup()
     try{controller.close()}catch{}
    }
    const send=(event:string,payload:unknown)=>{
     if(closed)return
     try{controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`))}catch{close()}
    }
    let checking=false
    const check=async()=>{
     if(closed||checking)return
     checking=true
     try{
      const version=await readVersion(name)
      const changed=version!==undefined&&version!==lastVersion
      // Re-validate the session and membership on every change, and at least every 5 seconds.
      if(changed||Date.now()-lastAuth>=5000){
       lastAuth=Date.now()
       let fresh
       try{fresh=await context(req)}catch{send('denied',{});close();return}
       if(fresh.personId!==person.id||fresh.name!==name){close();return}
       if(changed){
        lastVersion=fresh.v
        send('update',await view(c,fresh.p,fresh.v,fresh.person))
       }
      }
     }catch{}finally{checking=false}
    }
    wakeListener=()=>{void check()}
    addSubscriber(name,wakeListener)
    onAbort=close
    if(req.signal.aborted){close();return}
    req.signal.addEventListener('abort',onAbort,{once:true})
    send('ready',{version:v})
    await check()
    if(closed)return
    pollTimer=setInterval(()=>{void check()},1000)
    pingTimer=setInterval(()=>{if(!closed){try{controller.enqueue(enc.encode(': ping\n\n'))}catch{close()}}},10000)
    maxTimer=setTimeout(close,25000)
   },
   cancel:cleanup
  })
  return new Response(stream,{headers:{...headers,'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive','X-Accel-Buffering':'no'}})
 }
 const data=allowed(p,person)
 if(params.has('photo')){
  // Use the role-filtered view: clients have no photo keys and colleagues cannot see another technician's records.
  const record=data.records.find(r=>r.id===params.get('photo'))
  const side=params.get('side')
  const key=record?.kind==='Attendance'&&(side==='in'||side==='out')?record[side+'Photo']:record?.kind==='Exception'&&side==='review'?record.photo:undefined
  if(!key)return new Response('Unavailable',{status:404,headers})
  const content=await readAttachment(name,key)
  if(!content)return new Response('Missing photo',{status:404,headers})
  return new Response(Uint8Array.from(content),{headers:{...headers,'Content-Type':'image/jpeg','Content-Disposition':'inline; filename="attendance-selfie.jpg"','X-Content-Type-Options':'nosniff'}})
 }
 if(params.has('file')){
  const record=data.records.find(r=>r.id===params.get('file')&&r.key)
  if(!record)return new Response('Unavailable',{status:404,headers})
  const content=await readAttachment(name,record.key)
  if(!content)return new Response('Missing attachment',{status:404,headers})
  return new Response(Uint8Array.from(content),{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(record.filename),'X-Content-Type-Options':'nosniff'}})
 }
 return Response.json(await view(c,p,v,person),{headers})
}
async function api(req:Request){
 try{return await handle(req)}catch(e){
 if(e instanceof AccessError)return Response.json({error:e.message},{status:e.status,headers})
 if(e instanceof ProjectInputError)return Response.json({error:e.message},{status:400,headers})
 console.error('Project API storage failure',e instanceof Error&&'code' in e?e.code:e instanceof Error?e.message:undefined)
 return Response.json({error:'Storage unavailable. Please retry.'},{status:503,headers})
 }}
export {api as GET,api as POST}
