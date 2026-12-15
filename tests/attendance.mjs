import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,change,allowed,dateKey,assessFix,distanceMetres,parseFix,punch,requestReview,siteReady,demoSite,maxFixAgeSeconds} from '../app/model.ts'

// 09:30 IST on 13 Dec 2026
const t=Date.parse('2026-12-13T04:00:00Z')
const site={...demoSite}
// Points at a known bearing from the site: 1e-5 degrees of latitude ≈ 1.11 m.
const north=(m)=>({lat:site.lat+m/111195,lng:site.lng})
const fix=(m,accuracy=10,age=5)=>({...north(m),accuracy,at:t-age*1000})
function fixture(){
 const p=seed('a','owner@example.test',true,t)
 const [boss,tech,other,,,free,client]=p.people
 const act=(u,op,fields={})=>change(p,u,{op,...fields},{},t)
 return {p,act,boss,tech,other,free,client}
}

test('haversine distance is accurate at the site scale',()=>{
 assert.ok(Math.abs(distanceMetres(site,north(100))-100)<0.5)
 assert.equal(distanceMetres(site,site),0)
 // Hosur to Chennai Central is roughly 270 km.
 const d=distanceMetres(site,{lat:13.0827,lng:80.2707})/1000
 assert.ok(d>255&&d<285,String(d))
})

test('server assessment: inside, outside, low accuracy, stale, future clock, not configured',()=>{
 assert.equal(assessFix(site,fix(40),t).outcome,'accepted')
 assert.equal(assessFix(site,fix(99),t).outcome,'accepted')
 const out=assessFix(site,fix(180),t)
 assert.equal(out.outcome,'outside');assert.ok(out.distance>170&&out.distance<190)
 assert.equal(assessFix(site,fix(10,site.accuracy+1),t).outcome,'low_accuracy')
 assert.equal(assessFix(site,fix(10,10,maxFixAgeSeconds+1),t).outcome,'stale')
 assert.equal(assessFix(site,fix(10,10,-120),t).outcome,'stale')
 assert.equal(assessFix(null,fix(10),t).outcome,'not_configured')
 assert.equal(assessFix({...site,enabled:false},fix(10),t).outcome,'not_configured')
 assert.equal(assessFix({...site,lat:0,lng:0},fix(10),t).outcome,'not_configured')
})

test('malformed location input is refused',()=>{
 assert.throws(()=>parseFix({lat:'91',lng:'77',accuracy:'5',fixedAt:String(t)}))
 assert.throws(()=>parseFix({lat:'',lng:'77',accuracy:'5',fixedAt:String(t)}))
 assert.throws(()=>parseFix({lat:'12',lng:'77',accuracy:'0',fixedAt:String(t)}))
 assert.throws(()=>parseFix({lat:'12',lng:'77',accuracy:'5',fixedAt:'x'}))
 assert.deepEqual(parseFix({lat:'12.5',lng:'77.1',accuracy:'5',fixedAt:'1'}),{lat:12.5,lng:77.1,accuracy:5,at:1})
})

test('normal check in and check out use server time and record verification',()=>{
 const {p,free}=fixture()
 const r=punch(p,free,'Check in',{distance:12.3,accuracy:7.6},t)
 assert.equal(r.created,new Date(t).toISOString())
 assert.equal(r.date,dateKey(t))
 assert.deepEqual([r.status,r.inVia,r.inDist,r.inAcc],['On site','GPS','12.3','8'])
 const later=t+8*3600e3
 punch(p,free,'Check out',{distance:30,accuracy:5},later)
 assert.deepEqual([r.status,r.out,r.outVia],['Completed',new Date(later).toISOString(),'GPS'])
 assert.throws(()=>punch(p,free,'Check out',{distance:30,accuracy:5},later),/no open shift/)
})

test('only active technicians may punch',()=>{
 const {p,boss,client,act,free}=fixture()
 assert.throws(()=>punch(p,boss,'Check in',{distance:1,accuracy:1},t))
 assert.throws(()=>punch(p,client,'Check in',{distance:1,accuracy:1},t))
 act(boss,'Deactivate',{id:free.id})
 assert.throws(()=>punch(p,free,'Check in',{distance:1,accuracy:1},t))
})

test('a pending exception does not change the confirmed shift; approval records it with reviewer and reason',()=>{
 const {p,act,boss,free,tech}=fixture()
 // The seeded demo already has a pending check-in request for this technician.
 const seeded=p.records.find(r=>r.kind==='Exception'&&r.by===free.id&&r.status==='Pending')
 assert.ok(seeded)
 assert.throws(()=>requestReview(p,free,{action:'Check in',reason:'outside',attempted:new Date(t).toISOString()},'again',t),/already pending/)
 assert.ok(!p.records.some(r=>r.kind==='Attendance'&&r.by===free.id&&r.date===dateKey(t)))
 assert.throws(()=>act(tech,'Approve exception',{id:seeded.id,note:'ok'}))
 assert.throws(()=>act(boss,'Approve exception',{id:seeded.id}),/note/)
 act(boss,'Approve exception',{id:seeded.id,note:'Confirmed by site supervisor by phone'})
 assert.deepEqual([seeded.status,seeded.reviewer,seeded.response],['Approved',boss.id,'Confirmed by site supervisor by phone'])
 assert.equal(seeded.reviewed,new Date(t).toISOString())
 const shift=p.records.find(r=>r.id===seeded.result)
 assert.deepEqual([shift.kind,shift.by,shift.created,shift.status,shift.inVia],['Attendance',free.id,seeded.attempted,'On site','Manager approved'])
 assert.throws(()=>act(boss,'Decline exception',{id:seeded.id,note:'late'}),/already been decided/)
 assert.equal(p.events[0].action,'Exception · Check in · Approved')
})

test('declined exception leaves attendance untouched; check-out review closes the open shift only on approval',()=>{
 const {p,act,boss,tech}=fixture()
 const open=p.records.find(r=>r.kind==='Attendance'&&r.by===tech.id&&!r.out)
 assert.ok(open)
 const later=t+8*3600e3,attempted=new Date(later-60e3).toISOString()
 const ex=requestReview(p,tech,{action:'Check out',reason:'low_accuracy',attempted,accuracy:180,distance:60,lat:12.7,lng:77.8},'Indoors in the pump room',later)
 assert.equal(open.status,'On site')
 act(boss,'Decline exception',{id:ex.id,note:'Retry from the courtyard'})
 assert.deepEqual([ex.status,ex.response,open.out],['Declined','Retry from the courtyard',undefined])
 const again=requestReview(p,tech,{action:'Check out',reason:'denied',attempted},'Location blocked on new phone',later)
 change(p,boss,{op:'Approve exception',id:again.id,note:'Verified with CCTV log'},{},later)
 assert.deepEqual([open.status,open.out,open.outVia],['Completed',attempted,'Manager approved'])
})

test('stale or unconfigured attempts cannot be sent for review; old attempts expire',()=>{
 const {p,tech}=fixture()
 const now=new Date(t).toISOString()
 assert.throws(()=>requestReview(p,tech,{action:'Check out',reason:'stale',attempted:now},'x',t))
 assert.throws(()=>requestReview(p,tech,{action:'Check out',reason:'not_configured',attempted:now},'x',t))
 assert.throws(()=>requestReview(p,tech,{action:'Check out',reason:'outside',attempted:new Date(t-7*3600e3).toISOString()},'x',t),/too old/)
 assert.throws(()=>requestReview(p,tech,{action:'Check out',reason:'outside',attempted:now},'  ',t),/Explain/)
})

test('a verified punch supersedes a pending request for the same action',()=>{
 const {p,free}=fixture()
 const seeded=p.records.find(r=>r.kind==='Exception'&&r.by===free.id&&r.status==='Pending')
 punch(p,free,'Check in',{distance:5,accuracy:5},t)
 assert.equal(seeded.status,'Superseded')
})

test('client view shows confirmed times only; no location, verification or exceptions',()=>{
 const {p,client,tech,boss}=fixture()
 const photographed=p.records.find(r=>r.kind==='Attendance')
 photographed.inPhoto='project/private-checkin';photographed.inPhotoAt=new Date(t).toISOString()
 photographed.outPhoto='project/private-checkout';photographed.outPhotoAt=new Date(t).toISOString()
 const view=allowed(p,client)
 assert.equal(view.site,null)
 assert.ok(!view.records.some(r=>r.kind==='Exception'))
 const shifts=view.records.filter(r=>r.kind==='Attendance')
 assert.ok(shifts.length>0)
 for(const r of shifts)assert.deepEqual(Object.keys(r).filter(k=>!['id','kind','date','by','created','out','status'].includes(k)),[])
 const json=JSON.stringify(view)
 for(const leak of ['inDist','inAcc','outDist','lat":','lng":','184.6','pump room','inPhoto','outPhoto','private-checkin','private-checkout'])assert.ok(!json.includes(leak),leak)
 // Technicians see their own requests without coordinates; managers see everything.
 const own=allowed(p,p.people.find(u=>u.id==='p4')).records.find(r=>r.kind==='Exception')
 assert.ok(own&&own.lat===undefined&&own.note)
 assert.equal(allowed(p,tech).site.lat,0)
 assert.ok(allowed(p,boss).records.find(r=>r.kind==='Exception').lat)
})

test('site settings: manager only, validated, required before GPS is enabled in the project workspace',()=>{
 const blank=seed('a','owner@example.test',false,t)
 assert.equal(blank.site,null)
 assert.ok(!siteReady(blank.site))
 const boss=blank.people[0]
 blank.people.push({id:'x',name:'T',role:'Technician',email:'t@example.test',active:true})
 const techX=blank.people[1]
 const set=(u,f)=>change(blank,u,{op:'Attendance site',...f},{},t)
 assert.throws(()=>set(techX,{siteLat:'12.7',siteLng:'77.8',radius:'150',siteAccuracy:'40',enabled:'1'}))
 assert.throws(()=>set(boss,{siteLat:'0',siteLng:'0',radius:'150',siteAccuracy:'40',enabled:'1'}))
 assert.throws(()=>set(boss,{siteLat:'12.7',siteLng:'77.8',radius:'5',siteAccuracy:'40',enabled:'1'}))
 assert.throws(()=>set(boss,{siteLat:'12.7',siteLng:'77.8',radius:'150',siteAccuracy:'1',enabled:'1'}))
 set(boss,{siteLat:'12.7412345',siteLng:'77.8256789',radius:'150',siteAccuracy:'40'})
 assert.ok(!siteReady(blank.site),'saved but not enabled')
 set(boss,{siteLat:'12.7412345',siteLng:'77.8256789',radius:'150',siteAccuracy:'40',enabled:'1'})
 assert.ok(siteReady(blank.site))
 assert.deepEqual([blank.site.radius,blank.site.demo,blank.site.by],[150,false,boss.id])
})
