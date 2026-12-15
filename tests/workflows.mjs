import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,change,allowed,offset,dateKey,daily,weekly,finalLab,punch} from '../app/model.ts'
const t=Date.parse('2026-12-12T16:00:00Z')
const today=dateKey(t)
function fixture(){
 const p=seed('a','owner@example.test',true,t)
 const [boss,tech,other,,,free,client]=p.people
 const act=(u,op,fields={},file={})=>change(p,u,{op,...fields},file,t)
 return {p,act,boss,tech,other,free,client}
}
test('separate blank project, IST day boundary',()=>{
 assert.equal(dateKey(Date.parse('2026-12-12T18:30:00Z')),'2026-12-13')
 assert.equal(seed('a','a',false,t).records.length,0)
})
const geo={distance:10,accuracy:8}
test('attendance cannot be duplicated, closed by a colleague, or recorded without GPS',()=>{
 const {p,act,free,tech}=fixture()
 assert.throws(()=>act(free,'Check in'),/GPS/)
 punch(p,free,'Check in',geo,t);let id=p.records[0].id
 assert.throws(()=>punch(p,free,'Check in',geo,t))
 assert.throws(()=>act(free,'Check out',{id}),/GPS/)
 assert.equal(p.records.find(r=>r.id===id).status,'On site')
 punch(p,free,'Check out',geo,t);assert.equal(p.records.find(r=>r.id===id).status,'Completed')
 assert.throws(()=>punch(p,free,'Check in',geo,t))
})
test('manager approves leave and team privacy is preserved',()=>{
 const {p,act,boss,tech,free,client}=fixture()
 const dates={from:today,to:today,note:'test'}
 act(free,'Request leave',dates);const id=p.records[0].id
 assert.throws(()=>act(free,'Request leave',dates))
 assert.throws(()=>act(tech,'Approve',{id}))
 act(boss,'Approve',{id})
 assert.equal(allowed(p,free).events[0].action,'Leave · Approved')
 assert.throws(()=>punch(p,free,'Check in',geo,t),/leave/)
 for(const u of [client,tech]){const view=allowed(p,u);assert.ok(!view.records.some(r=>r.id===id));assert.ok(!view.events.some(e=>e.target===id))}
})
test('incident requires acknowledgement before resolution, with explanation',()=>{
 const {p,act,boss,tech,client}=fixture()
 act(tech,'Raise alert',{title:'demo',point:'site',note:'test'})
 const id=p.records[0].id
 assert.equal(allowed(p,boss).events[0].target,id)
 assert.throws(()=>act(client,'Acknowledge',{id}))
 assert.throws(()=>act(boss,'Resolve',{id,note:'test'}))
 act(boss,'Acknowledge',{id})
 assert.throws(()=>act(boss,'Resolve',{id}))
 act(boss,'Resolve',{id,note:'Maintenance recorded'})
 assert.equal(allowed(p,tech).records[0].status,'Resolved')
})
test('daily, weekly and final lab records, mandatory evidence and review',()=>{
 const {p,act,boss,tech,client}=fixture()
 for(const stage of [daily,weekly,finalLab]){
 const data={stage,lab:'Lab',date:today,sample:stage,point:'outlet',stream:'Treated grey water',results:'pH 7.4'}
 if(stage!==daily)assert.throws(()=>act(tech,'Log test',data))
 act(tech,'Log test',data,{key:'test'})
 const id=p.records[0].id
 assert.ok(!allowed(p,client).records.some(r=>r.id===id))
 act(boss,'Mark reviewed',{id})
 assert.equal(allowed(p,client).records[0].status,'Reviewed')
 assert.throws(()=>act(boss,'Approve',{id}))
 }
})
test('reports support correction, approval and client release',()=>{
 const {p,act,boss,free,client}=fixture()
 const data={date:today,work:'inspection',input:'10',treated:'8',black:'2'}
 assert.throws(()=>act(free,'Daily report',{...data,black:'-5'}))
 act(free,'Daily report',data)
 assert.throws(()=>act(free,'Daily report',data))
 act(boss,'Return',{id:p.records[0].id,note:'revise'})
 act(free,'Daily report',{...data,input:'11'})
 const id=p.records[0].id
 act(boss,'Approve',{id})
 assert.equal(allowed(p,client).records[0].input,'11')
})
test('tender register and multiple print events',()=>{
 const {p,act,boss,free,client}=fixture()
 const data={date:today,title:'Test',ref:'REF',category:'Work order'}
 assert.throws(()=>act(free,'Register document',data))
 assert.throws(()=>act(boss,'Register document',data))
 act(boss,'Register document',{...data,note:'cabinet'})
 const id=p.records[0].id
 for(const printRef of ['a','b'])act(boss,'Register print',{id,printRef})
 assert.equal(allowed(p,client).events.filter(e=>e.target===id).length,3)
})
test('inactive technician cannot make entries',()=>{
 const {p,act,boss}=fixture()
 act(boss,'Add member',{email:'new@example.test',name:'Demo',role:'Technician'})
 const u=p.people.at(-1)
 act(boss,'Deactivate',{id:u.id})
 assert.throws(()=>punch(p,u,'Check in',geo,t))
 act(boss,'Reactivate',{id:u.id});punch(p,u,'Check in',geo,t)
})
test('manager can create, update and delete technicians safely',()=>{
 const {p,act,boss,tech}=fixture()
 act(boss,'Add member',{email:'tech2@example.test',name:'Tech Two',role:'Technician'})
 const u=p.people.at(-1)
 act(boss,'Edit member',{id:u.id,name:'Tech Two Updated',email:'tech2.new@example.test',role:'Technician'})
 assert.equal(u.name,'Tech Two Updated')
 assert.equal(u.email,'tech2.new@example.test')
 assert.throws(()=>act(boss,'Edit member',{id:u.id,name:'Dup',email:boss.email,role:'Technician'}))
 act(boss,'Delete member',{id:u.id})
 assert.ok(!p.people.some(x=>x.id===u.id))
 assert.throws(()=>act(boss,'Delete member',{id:tech.id}))
})
