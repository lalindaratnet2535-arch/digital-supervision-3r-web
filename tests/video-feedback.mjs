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
async function fixture(role,school_id,active=true){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,role,school_id,active,supervisor_position:(role==='supervisor')?'academic_head':null}));const c=createClient(url,pub,opt);ok(await c.auth.signInWithPassword({email,password}));return {id,c}}
const t=await fixture('teacher',school),s=await fixture('supervisor',school),d=await fixture('director',school),a=await fixture('admin',null),x=await fixture('teacher',other),u=await fixture('supervisor',school)
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic video feedback cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const draft=ok(await t.c.from('teaching_videos').insert({assignment_id:assignment,title:'Synthetic draft',duration_seconds:30}).select('id').single()).id
const submitted=ok(await root.from('teaching_videos').insert({assignment_id:assignment,title:'Synthetic submitted metadata only',duration_seconds:30,status:'submitted',external_url:'https://www.youtube.com/watch?v=AbcDef123_4'}).select('id').single()).id
const payload={video_id:submitted,at_seconds:12,body:'Synthetic feedback'}
const add=(c,p=payload)=>c.from('video_comments').insert(p).select('id,author_id,at_seconds').single()
const count=async(c)=>ok(await c.from('video_comments').select('id').eq('video_id',submitted)).length
try{
 const yt='https://www.youtube.com/watch?v=AbcDef123_4',drive='https://drive.google.com/file/d/ExampleFileId123/view'
 const pl=ok(await t.c.from('lesson_plans').insert({assignment_id:assignment,title:'Synthetic linked plan',external_url:drive}).select('id,external_url').single())
 check(pl.external_url,drive,'teacher creates Drive-linked draft')
 check(ok(await t.c.from('teaching_videos').update({external_url:yt}).eq('id',draft).select('external_url').single()).external_url,yt,'teacher links YouTube draft')
 await deny(t.c.from('lesson_plans').update({external_url:'https://evil.example/file'}).eq('id',pl.id).select('id').single(),'DB rejects arbitrary plan URL')
 await deny(t.c.from('teaching_videos').update({external_url:'https://www.youtube.com.evil.example/watch?v=AbcDef123_4'}).eq('id',draft).select('id').single(),'DB rejects forged YouTube host')
 await deny(t.c.from('lesson_plans').update({external_url:'https://drive.google.com/file/d/ExampleFileId123/view?token=secret'}).eq('id',pl.id).select('id').single(),'DB rejects query credentials')
 await deny(x.c.from('teaching_videos').update({external_url:yt}).eq('id',draft).select('id').single(),'outside link update denied')
 await deny(s.c.from('teaching_videos').update({external_url:yt}).eq('id',draft).select('id').single(),'supervisor link edit denied')
 check(ok(await s.c.from('lesson_plans').select('external_url').eq('id',pl.id)).length,0,'supervisor cannot see draft link')
 await deny(t.c.from('teaching_videos').update({status:'submitted'}).eq('id',draft).select('id').single(),'link alone does not authorize submission')
 await deny(t.c.from('lesson_plans').update({external_share_confirmed:true}).eq('id',pl.id).select('id').single(),'attestation cannot be stored on draft')
 await deny(t.c.from('lesson_plans').update({external_url:'https://docs.google.com/document/d/ExampleFileId123/edit'}).eq('id',pl.id).select('id').single(),'PDF workflow rejects native Docs URL')
 await deny(t.c.from('teaching_videos').update({external_url:yt}).eq('id',submitted).select('id').single(),'submitted link immutable')
 check(ok(await s.c.from('teaching_videos').select('external_url').eq('id',submitted).single()).external_url,yt,'supervisor sees submitted link')
 check(ok(await x.c.from('teaching_videos').select('external_url').eq('id',submitted)).length,0,'outside cannot read submitted link')
 await deny(add(t.c,{...payload,video_id:draft}),'draft video feedback denied')
 await deny(add(s.c,{...payload,video_id:draft}),'supervisor draft feedback denied')
 await deny(s.c.from('teaching_videos').update({status:'submitted',external_share_confirmed:true}).eq('id',draft).select('id').single(),'supervisor cannot submit teacher link')
 await deny(x.c.from('lesson_plans').update({status:'submitted',external_share_confirmed:true}).eq('id',pl.id).select('id').single(),'outside cannot submit plan')
 check(ok(await t.c.from('lesson_plans').update({status:'submitted',external_share_confirmed:true}).eq('id',pl.id).select('status').single()).status,'submitted','teacher submits attested PDF link')
 check(ok(await s.c.from('lesson_plans').select('external_url').eq('id',pl.id).single()).external_url,drive,'assigned supervisor reads submitted PDF link')
 check(ok(await t.c.from('teaching_videos').update({status:'submitted',external_share_confirmed:true}).eq('id',draft).select('status').single()).status,'submitted','teacher submits attested YouTube link')
 await deny(t.c.from('teaching_videos').update({external_url:'https://www.youtube.com/watch?v=AbcDef123_5'}).eq('id',draft).select('id').single(),'submitted YouTube cannot be replaced')
 await deny(t.c.from('lesson_plans').update({status:'draft'}).eq('id',pl.id).select('id').single(),'submitted plan cannot reopen')
 check(ok(await d.c.from('lesson_plans').select('id').eq('id',pl.id)).length,1,'director reads submitted plan')
 check(ok(await x.c.from('lesson_plans').select('id').eq('id',pl.id)).length,0,'outside cannot read submitted plan')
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
