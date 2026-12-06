import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opt={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opt),anon=createClient(url,pub,opt)
const ok=r=>{if(r.error)throw Error('fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
let checks=0
const check=(v,e,label)=>{assert.equal(v,e,label);checks++;console.log('PASS '+label)}
const deny=async(req,label)=>check(Boolean((await req).error),true,label)
const school=ok(await root.from('schools').insert({name:'Synthetic conversation school'}).select('id').single()).id
const outside=ok(await root.from('schools').insert({name:'Synthetic conversation outside'}).select('id').single()).id
async function fixture(role,school_id){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa1!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,school_id,role,supervisor_position:(role==='supervisor')?'academic_head':null}));const c=createClient(url,pub,opt);ok(await c.auth.signInWithPassword({email,password}));return {id,c}}
const t=await fixture('teacher',school),s=await fixture('supervisor',school),d=await fixture('director',school),a=await fixture('admin',null),x=await fixture('teacher',outside),u=await fixture('teacher',school)
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic conversation cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const payload={assignment_id:assignment,body:'Synthetic chat'}
const send=(c,p=payload)=>c.from('messages').insert(p).select('id,sender_id').single()
const read=async c=>ok(await c.from('messages').select('id').eq('assignment_id',assignment)).length
try{
 const first=ok(await send(t.c));check(first.sender_id,t.id,'teacher message identity')
 check(ok(await send(s.c)).sender_id,s.id,'supervisor reply identity')
 check(await read(t.c),2,'teacher reads conversation');check(await read(s.c),2,'supervisor reads conversation')
 for(const [label,f] of [['director',d],['admin',a],['outside teacher',x],['unassigned teacher',u]]){check(await read(f.c),0,label+' cannot read chat');await deny(send(f.c),label+' cannot send chat')}
 await deny(send(anon),'anonymous send denied')
 await deny(send(t.c,{...payload,sender_id:s.id}),'forged sender denied')
 await deny(send(s.c,{...payload,body:' '}),'empty message denied')
 await deny(t.c.from('messages').update({body:'changed'}).eq('id',first.id),'message edit denied')
 await deny(t.c.from('messages').delete().eq('id',first.id),'message delete denied')
 const note=ok(await root.from('notifications').insert({recipient_id:t.id,assignment_id:assignment,title:'Synthetic notification'}).select('id').single()).id
 check(ok(await t.c.from('notifications').select('id').eq('id',note)).length,1,'recipient sees notification')
 check(ok(await s.c.from('notifications').select('id').eq('id',note)).length,0,'other participant cannot see notification')
 check(ok(await a.c.from('notifications').select('id').eq('id',note)).length,0,'admin cannot see notification')
 await deny(s.c.from('notifications').update({read_at:new Date().toISOString()}).eq('id',note).select('id').single(),'nonrecipient cannot mark read')
 await deny(t.c.from('notifications').insert({recipient_id:s.id,assignment_id:assignment,title:'Forged notification'}),'client notification injection denied')
 check(Boolean(ok(await t.c.from('notifications').update({read_at:new Date().toISOString()}).eq('id',note).select('read_at').single()).read_at),true,'recipient marks read')
 ok(await root.from('supervision_cycles').update({status:'closed'}).eq('id',cycle))
 await deny(send(t.c),'closed cycle cannot send')
 check(await read(t.c),2,'closed cycle historical chat')
 console.log('Scoped conversations integration: '+checks+' checks passed')
}finally{for(const f of [t,s,d,a,x,u])await f.c.auth.signOut()}
