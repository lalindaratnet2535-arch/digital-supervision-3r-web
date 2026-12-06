import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local stack only')
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opts),anon=createClient(url,pub,opts)
const ok=r=>{if(r.error)throw Error('fixture error: '+(r.error.code||r.error.status||'unknown'));return r.data}
let checks=0
const check=(a,b,label)=>{assert.equal(a,b,label);checks++;console.log('PASS '+label)}
const deny=async(r,label)=>check(Boolean((await r).error),true,label)
const school=ok(await root.from('schools').insert({name:'Synthetic IDP school'}).select('id').single()).id
const outside=ok(await root.from('schools').insert({name:'Synthetic other IDP school'}).select('id').single()).id
async function fixture(role,school_id,active=true){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa1!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,school_id,role,active,supervisor_position:(role==='supervisor')?'academic_head':null}));const c=createClient(url,pub,opts);ok(await c.auth.signInWithPassword({email,password}));return {id,c}}
const t=await fixture('teacher',school),s=await fixture('supervisor',school),d=await fixture('director',school),a=await fixture('admin',null),u=await fixture('supervisor',school),x=await fixture('teacher',outside)
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic IDP cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const payload={assignment_id:assignment,goal:'Synthetic development goal',target_date:'2026-12-20'}
const add=(c,p=payload)=>c.from('development_plans').insert(p).select('id,status').single()
const update=(c,id,status)=>c.from('development_plans').update({status}).eq('id',id).select('status').single()
const read=(c,id)=>c.from('development_plans').select('id,status').eq('id',id)
try{
 for(const [label,f] of [['teacher',t],['director',d],['admin',a],['unassigned supervisor',u],['outside teacher',x]])await deny(add(f.c),label+' cannot create plan')
 await deny(add(anon),'anonymous create denied')
 await deny(add(s.c,{...payload,target_date:null}),'target date required')
 await deny(add(s.c,{...payload,goal:' '}),'empty goal denied')
 await deny(add(s.c,{...payload,status:'completed'}),'cannot create completed plan')
 const row=ok(await add(s.c));check(row.status,'planned','supervisor creates planned goal')
 for(const [label,f] of [['teacher',t],['supervisor',s],['director',d]])check(ok(await read(f.c,row.id)).length,1,label+' reads assigned plan')
 for(const [label,f] of [['admin',a],['unassigned',u],['outside',x]])check(ok(await read(f.c,row.id)).length,0,label+' cannot read plan')
 await deny(update(t.c,row.id,'completed'),'teacher cannot skip status')
 await deny(update(s.c,row.id,'completed'),'supervisor cannot skip start')
 await deny(update(s.c,row.id,'in_progress'),'supervisor cannot start for teacher')
 await deny(update(d.c,row.id,'in_progress'),'director read only')
 await deny(update(a.c,row.id,'in_progress'),'admin cannot change teaching plan')
 await deny(update(x.c,row.id,'in_progress'),'cross-school transition denied')
 await deny(update(u.c,row.id,'in_progress'),'unassigned supervisor transition denied')
 await deny(t.c.from('development_plans').update({goal:'changed'}).eq('id',row.id).select('id').single(),'goal immutable')
 await deny(s.c.from('development_plans').update({target_date:'2027-01-01'}).eq('id',row.id).select('id').single(),'target date immutable')
 check(ok(await update(t.c,row.id,'in_progress')).status,'in_progress','teacher starts own goal')
 await deny(update(t.c,row.id,'completed'),'teacher cannot approve completion')
 await deny(update(s.c,row.id,'planned'),'supervisor cannot reverse state')
 check(ok(await update(s.c,row.id,'completed')).status,'completed','assigned supervisor completes')
 await deny(update(t.c,row.id,'in_progress'),'completed cannot reopen')
 await deny(s.c.from('development_plans').delete().eq('id',row.id),'client deletion denied')
 const later=ok(await add(s.c))
 ok(await root.from('supervision_cycles').update({status:'closed'}).eq('id',cycle))
 await deny(update(t.c,later.id,'in_progress'),'closed cycle cannot start plan')
 await deny(add(s.c),'closed cycle cannot create')
 check(ok(await read(t.c,row.id))[0].status,'completed','closed cycle historical read retained')
 console.log('Development plan integration: '+checks+' checks passed')
}finally{for(const f of [t,s,d,a,u,x])await f.c.auth.signOut()}
