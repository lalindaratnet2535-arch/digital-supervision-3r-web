import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local project only')
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('API fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
const school=ok(await admin.from('schools').insert({name:'Planning synthetic A'}).select('id').single()).id
const outside=ok(await admin.from('schools').insert({name:'Planning synthetic B'}).select('id').single()).id
async function user(role,school_id,active=true){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!';const u=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user;ok(await admin.from('profiles').insert({id:u.id,display_name:'Synthetic '+role}));ok(await admin.from('user_roles').insert({user_id:u.id,role,school_id,active}));const c=createClient(url,pub,opts);ok(await c.auth.signInWithPassword({email,password}));return {id:u.id,c}}
const director=await user('director',school),teacher=await user('teacher',school),supervisor=await user('supervisor',school),foreign=await user('teacher',outside),other=await user('director',outside),disabled=await user('teacher',school,false),second=await user('teacher',school),root=await user('admin',null)
let checks=0
const check=(actual,expected,label)=>{assert.equal(actual,expected,label);checks++;console.log('PASS '+label)}
const deny=async (req,label)=>check(Boolean((await req).error),true,label)
const cycleData={school_id:school,title:'Synthetic director plan',starts_on:'2026-12-01',ends_on:'2026-12-31'}
const cycles=c=>c.from('supervision_cycles')
const assignments=c=>c.from('supervision_assignments')
const d=director.c
try{
 await deny(cycles(teacher.c).insert(cycleData),'teacher cannot create cycle')
 await deny(cycles(supervisor.c).insert(cycleData),'supervisor cannot create cycle')
 await deny(cycles(root.c).insert(cycleData),'admin client cannot create director cycle')
 await deny(cycles(other.c).insert(cycleData),'foreign director cannot create cycle')
 await deny(cycles(d).insert({...cycleData,status:'active'}),'cannot bypass planned status')
 await deny(cycles(d).insert({...cycleData,ends_on:'2026-11-30'}),'invalid dates rejected')
 const c=ok(await cycles(d).insert(cycleData).select('id,status').single())
 check(c.status,'planned','director creates planned cycle')
 const assignment={cycle_id:c.id,teacher_id:teacher.id,supervisor_id:supervisor.id}
 await deny(cycles(d).update({status:'active'}).eq('id',c.id).select('id').single(),'empty cycle cannot activate')
 await deny(assignments(teacher.c).insert(assignment),'teacher cannot assign')
 await deny(assignments(other.c).insert(assignment),'foreign director cannot assign')
 await deny(assignments(d).insert({...assignment,teacher_id:foreign.id}),'cross-school participant rejected')
 await deny(assignments(d).insert({...assignment,teacher_id:disabled.id}),'inactive participant rejected')
 await deny(assignments(d).insert({...assignment,teacher_id:supervisor.id,supervisor_id:teacher.id}),'incorrect roles rejected')
 const a=ok(await assignments(d).insert(assignment).select('id,status').single())
 check(a.status,'assigned','director assigns active same-school pair and reads returning row')
 check(ok(await assignments(d).select('id').eq('id',a.id)).length,1,'director reads newly assigned row')
 check(ok(await assignments(other.c).select('id').eq('id',a.id)).length,0,'foreign director denied read')
 await deny(assignments(d).insert(assignment),'duplicate assignment rejected')
 check(ok(await assignments(teacher.c).select('id').eq('id',a.id)).length,1,'teacher reads own assignment')
 check(ok(await assignments(supervisor.c).select('id').eq('id',a.id)).length,1,'supervisor reads own assignment')
 check(ok(await assignments(foreign.c).select('id').eq('id',a.id)).length,0,'foreign teacher denied read')
 await deny(teacher.c.from('reflections').insert({assignment_id:a.id,body:'before activation'}),'planned cycle cannot accept draft')
 await deny(cycles(other.c).update({status:'active'}).eq('id',c.id).select('id').single(),'foreign director cannot activate')
 await deny(cycles(d).update({school_id:outside}).eq('id',c.id),'director cannot change school')
 await deny(cycles(d).update({status:'closed'}).eq('id',c.id).select('id').single(),'cannot skip to closed')
 check(ok(await cycles(d).update({status:'active'}).eq('id',c.id).select('status').single()).status,'active','director activates assigned cycle')
 await deny(assignments(d).insert({...assignment,teacher_id:second.id}),'active cycle rejects new distinct assignment')
 await deny(cycles(d).update({status:'planned'}).eq('id',c.id).select('id').single(),'cannot reopen to planned')
 const draft=ok(await teacher.c.from('reflections').insert({assignment_id:a.id,body:'Synthetic active draft'}).select('id').single())
 check(Boolean(draft.id),true,'active cycle accepts own teacher draft')
 await deny(assignments(d).update({teacher_id:foreign.id}).eq('id',a.id),'director cannot reassign protected columns')
 await deny(cycles(d).delete().eq('id',c.id),'director cannot delete cycle')
 await deny(createClient(url,pub,opts).from('supervision_cycles').insert(cycleData),'anonymous cannot create cycle')
 console.log('Director planning integration: '+checks+' checks passed (isolated local stack)')
}finally{for(const x of [director,teacher,supervisor,foreign,other,disabled,second,root])await x.c.auth.signOut()}
