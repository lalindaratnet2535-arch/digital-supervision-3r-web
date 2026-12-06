import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local stack only')
const opt={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opt),anon=createClient(url,pub,opt)
const ok=r=>{if(r.error)throw Error('Fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
let checks=0
const check=(v,e,label)=>{assert.equal(v,e,label);checks++;console.log('PASS '+label)}
const deny=async(req,label)=>check(Boolean((await req).error),true,label)
const school=ok(await root.from('schools').insert({name:'Synthetic video feedback school'}).select('id').single()).id
const other=ok(await root.from('schools').insert({name:'Synthetic outside feedback school'}).select('id').single()).id
async function fixture(role,school_id,active=true){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,role,school_id,active}));const c=createClient(url,pub,opt);ok(await c.auth.signInWithPassword({email,password}));return {id,c}}
const t=await fixture('teacher',school),s=await fixture('supervisor',school),d=await fixture('director',school),a=await fixture('admin',null),x=await fixture('teacher',other),u=await fixture('supervisor',school)
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic video feedback cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const draft=ok(await t.c.from('teaching_videos').insert({assignment_id:assignment,title:'Synthetic draft',duration_seconds:30}).select('id').single()).id
const submitted=ok(await root.from('teaching_videos').insert({assignment_id:assignment,title:'Synthetic submitted metadata only',duration_seconds:30,status:'submitted'}).select('id').single()).id
const payload={video_id:submitted,at_seconds:12,body:'Synthetic feedback'}
const add=(c,p=payload)=>c.from('video_comments').insert(p).select('id,author_id,at_seconds').single()
const count=async(c)=>ok(await c.from('video_comments').select('id').eq('video_id',submitted)).length
try{
 await deny(add(t.c,{...payload,video_id:draft}),'draft video feedback denied')
 await deny(add(s.c,{...payload,video_id:draft}),'supervisor draft feedback denied')
 await deny(add(x.c),'cross-school feedback denied')
 await deny(add(u.c),'unassigned supervisor feedback denied')
 await deny(add(d.c),'director write denied')
 await deny(add(a.c),'admin write denied')
 await deny(add(anon),'anonymous feedback denied')
 await deny(add(s.c,{...payload,at_seconds:-1}),'negative timestamp denied')
 await deny(add(s.c,{...payload,at_seconds:31}),'timestamp past recorded duration denied')
 await deny(add(s.c,{...payload,body:' '}),'empty feedback denied')
 await deny(add(s.c,{...payload,author_id:t.id}),'forged author denied')
 const c=ok(await add(s.c));check(c.author_id,s.id,'assigned supervisor authors feedback');check(c.at_seconds,12,'timestamp retained')
 check(ok(await add(t.c,{...payload,at_seconds:30})).author_id,t.id,'teacher reflection at end timestamp')
 check(await count(s.c),2,'supervisor reads comments')
 check(await count(t.c),2,'teacher reads comments')
 check(await count(d.c),2,'school director reads comments')
 check(await count(a.c),0,'admin cannot read comments')
 check(await count(x.c),0,'outside teacher cannot read comments')
 check(await count(u.c),0,'unassigned supervisor cannot read comments')
 await deny(s.c.from('video_comments').update({body:'edited'}).eq('id',c.id),'comment update denied')
 await deny(s.c.from('video_comments').delete().eq('id',c.id),'comment delete denied')
 ok(await root.from('supervision_cycles').update({status:'closed'}).eq('id',cycle))
 await deny(add(t.c),'closed cycle feedback denied')
 check(await count(t.c),2,'closed cycle historical read retained')
 console.log('Video feedback integration: '+checks+' checks passed (isolated metadata fixtures; no playable file)')
}finally{for(const f of [t,s,d,a,x,u])await f.c.auth.signOut()}
