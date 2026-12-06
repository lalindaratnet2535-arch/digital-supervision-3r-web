// Local isolated Supabase only. Never log credentials or use a hosted service role.
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const url=process.env.API_URL
const pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY
const secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url && ['localhost','127.0.0.1'].includes(new URL(url).hostname),'local test URL required')
assert(pub&&secret,'local keys required')
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin=createClient(url,secret,options)
const ok=r=>{if(r.error)throw new Error('API operation failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
const schoolA=ok(await admin.from('schools').insert({name:'Synthetic school A'}).select('id').single()).id
const schoolB=ok(await admin.from('schools').insert({name:'Synthetic school B'}).select('id').single()).id
const users={}
for(const role of ['admin','director','supervisor','teacher','outside','unassigned']){
 const email=role+'-'+randomUUID()+'@example.test'
 const password=randomBytes(32).toString('hex')+'Aa!'
 const auth=ok(await admin.auth.admin.createUser({email,password,email_confirm:true}))
 const id=auth.user.id
 ok(await admin.from('profiles').insert({id,display_name:'Synthetic '+role}))
 ok(await admin.from('user_roles').insert({user_id:id,role:role==='outside'?'teacher':role==='unassigned'?'supervisor':role,school_id:role==='admin'?null:role==='outside'?schoolB:schoolA}))
 users[role]={id,email,password}
}
const cycle=ok(await admin.from('supervision_cycles').insert({school_id:schoolA,title:'Synthetic cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await admin.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:users.teacher.id,supervisor_id:users.supervisor.id}).select('id').single()).id
ok(await admin.from('lesson_plans').insert([{assignment_id:assignment,title:'Draft',status:'draft'},{assignment_id:assignment,title:'Submitted',status:'submitted'}]))
ok(await admin.from('messages').insert({assignment_id:assignment,sender_id:users.teacher.id,body:'Synthetic'}))
let checks=0
const check=(value,expected,label)=>{assert.equal(value,expected,label);checks++;console.log('PASS '+label)}
for(const role of Object.keys(users)){
 const u=users[role],c=createClient(url,pub,options)
 const invalid=await c.auth.signInWithPassword({email:u.email,password:randomBytes(32).toString('hex')})
 check(Boolean(invalid.error),true,role+' incorrect password rejected')
 const signed=ok(await c.auth.signInWithPassword({email:u.email,password:u.password}))
 check(signed.user.id,u.id,role+' actual password login')
 const identity=ok(await c.auth.getUser());check(identity.user.id,u.id,role+' server identity')
 const row=ok(await c.from('user_roles').select('role,active').eq('user_id',u.id).single())
 check(row.role,role==='outside'?'teacher':role==='unassigned'?'supervisor':role,role+' trusted role')
 const count=async table=>{const r=await c.from(table).select('id',{head:true,count:'exact'});ok(r);return r.count}
 check(await count('supervision_assignments'),['teacher','director','supervisor'].includes(role)?1:0,role+' assignment scope')
 check(await count('lesson_plans'),role==='teacher'?2:['director','supervisor'].includes(role)?1:0,role+' draft access')
 check(await count('messages'),['teacher','supervisor'].includes(role)?1:0,role+' private chat')
 if(role==='teacher'){const created=await c.from('lesson_plans').insert({assignment_id:assignment,title:'Synthetic draft via API'});check(!created.error,true,'teacher can create draft plan');const reflected=await c.from('reflections').insert({assignment_id:assignment,body:'Synthetic reflection'});check(!reflected.error,true,'teacher can create draft reflection');}
 if(role==='outside'||role==='unassigned'){const denied=await c.from('reflections').insert({assignment_id:assignment,body:'Synthetic denied reflection'});check(Boolean(denied.error),true,role+' draft write denied')}
 if(role==='teacher'){const escalation=await c.from('user_roles').update({role:'admin'}).eq('user_id',u.id);check(Boolean(escalation.error),true,'teacher cannot self-promote')}
 ok(await c.auth.signOut());check((await c.auth.getSession()).data.session,null,role+' logout')
}
const anon=createClient(url,pub,options);check(Boolean((await anon.from('schools').select('id')).error),true,'anonymous denied')
console.log('Auth/API integration: '+checks+' checks passed (isolated local stack)')
