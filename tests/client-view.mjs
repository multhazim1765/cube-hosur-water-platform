import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,change,allowed,clientSections} from '../app/model.ts'

const t=Date.parse('2026-12-13T04:00:00Z')
function fixture(){
 const p=seed('a','owner@example.test',true,t)
 const boss=p.people[0],client=p.people.find(u=>u.role==='Client'),tech=p.people.find(u=>u.role==='Technician')
 const save=(u,shown)=>change(p,u,{op:'Client view',...Object.fromEntries(shown.map(k=>['show'+k,'1']))},{},t)
 return {p,boss,client,tech,save}
}
const all=clientSections.map(([k])=>k)

test('every client section is shown until a manager changes it',()=>{
 const {p,client}=fixture()
 const view=allowed(p,client)
 assert.deepEqual(view.clientView,Object.fromEntries(all.map(k=>[k,true])))
 for(const k of ['Report','Test','Attendance','Alert'])assert.ok(view.records.some(r=>r.kind===k),k)
 assert.ok(view.events.length>0)
})

test('hidden sections are withheld from the client API',()=>{
 const {p,boss,client,save}=fixture()
 save(boss,['Report','Alert'])
 const view=allowed(p,client)
 assert.equal(view.clientView.Test,false)
 assert.equal(view.clientView.Report,true)
 assert.deepEqual([...new Set(view.records.map(r=>r.kind))].sort(),['Alert','Report'])
 assert.deepEqual(view.events,[])
 const authors=new Set(view.records.map(r=>r.by))
 assert.ok(view.people.every(u=>u.id===client.id||authors.has(u.id)))
 assert.match(p.events[0].action,/^Client view · hidden: Water testing, Attendance, Team members, Documents, Activity log$/)
})

test('client view settings do not affect managers or technicians',()=>{
 const {p,boss,tech,save}=fixture()
 const before=allowed(p,tech).records.length
 save(boss,[])
 assert.equal(allowed(p,boss).records.length,p.records.length)
 assert.equal(allowed(p,tech).records.length,before)
})

test('only managers can change the client view',()=>{
 const {boss,client,tech,save}=fixture()
 assert.throws(()=>save(tech,[]),/unavailable/)
 assert.throws(()=>save(client,[]),/unavailable/)
 assert.doesNotThrow(()=>save(boss,all))
})
