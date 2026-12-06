import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('Fixture error: '+(r.error.code||r.error.status||'unknown'));return r.data}
let checks=0
const check=(a,b,label)=>{assert.equal(a,b,label);checks++;console.log('PASS '+label)}
const deny=async(r,label)=>check(Boolean((await r).error),true,label)
const school=ok(await root.from('schools').insert({name:'Synthetic assessment school'}).select('id').single()).id
const outside=ok(await root.from('schools').insert({name:'Synthetic other assessment school'}).select('id').single()).id
async function user(role,school_id){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa1!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,school_id,role}));const c=createClient(url,pub,opts);ok(await c.auth.signInWithPassword({email,password}));return{id,c}}
const t=await user('teacher',school),s=await user('supervisor',school),d=await user('director',school),a=await user('admin',null),u=await user('supervisor',school),x=await user('teacher',outside),t2=await user('teacher',school),fd=await user('director',outside)
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic assessment cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const version='SYNTHETIC-TEST-'+randomUUID()
const criteria=ok(await root.from('assessment_criteria').insert([{rubric_version:version,code:'T01',label:'Synthetic fixture A'},{rubric_version:version,code:'T02',label:'Synthetic fixture B'},{rubric_version:version+'-other',code:'T01',label:'Synthetic fixture other'}]).select('id,rubric_version,code'))
const c1=criteria.find(c=>c.rubric_version===version&&c.code==='T01'),c2=criteria.find(c=>c.rubric_version===version&&c.code==='T02'),other=criteria.find(c=>c.rubric_version!==version)
const payload={assignment_id:assignment,rubric_version:version}
const create=(client,p=payload)=>client.from('assessments').insert(p).select('id,status,assessor_id').single()
try{
 for(const [name,f] of [['teacher',t],['director',d],['admin',a],['unassigned supervisor',u],['outside teacher',x]])await deny(create(f.c),name+' cannot create assessment')
 await deny(create(s.c,{...payload,rubric_version:'nonexistent'}),'unknown rubric rejected')
 await deny(create(s.c,{...payload,assessor_id:u.id}),'forged assessor denied')
 const release=(c,id)=>c.rpc('publish_assessment',{p_assessment_id:id})
 const draft=ok(await create(s.c));check(draft.status,'draft','assessment draft created');check(draft.assessor_id,s.id,'assessor identity')
 await deny(release(s.c,draft.id),'unapproved rubric cannot publish')
 await deny(s.c.from('approved_assessment_rubrics').insert({rubric_version:version}),'supervisor cannot approve rubric')
 ok(await root.from('approved_assessment_rubrics').insert({rubric_version:version}))
 await deny(release(s.c,draft.id),'empty assessment cannot publish')
 const score={assessment_id:draft.id,criterion_id:c1.id,rubric_version:version,score:3,comment:'Synthetic comment'}
 const add=(client,p=score)=>client.from('assessment_scores').insert(p).select('id,score').single()
 await deny(add(t.c),'teacher cannot score')
 await deny(add(u.c),'unassigned supervisor cannot score')
 await deny(add(s.c,{...score,score:0}),'score below range denied')
 await deny(add(s.c,{...score,score:6}),'score above range denied')
 await deny(add(s.c,{...score,criterion_id:other.id}),'wrong criterion version denied')
 const row=ok(await add(s.c));check(row.score,3,'draft score saved')
 await deny(add(s.c),'duplicate criterion denied')
 await deny(release(s.c,draft.id),'partial assessment cannot publish')
 check(ok(await s.c.from('assessment_scores').update({score:4}).eq('id',row.id).select('score').single()).score,4,'draft score updated')
 check(ok(await add(s.c,{...score,criterion_id:c2.id,score:5})).score,5,'second score saved')
 await deny(release(s.c,draft.id),'missing overall feedback cannot publish')
 check(ok(await s.c.from('assessments').update({feedback:'Synthetic feedback'}).eq('id',draft.id).select('feedback').single()).feedback,'Synthetic feedback','feedback saved')
 for(const [name,f] of [['teacher',t],['director',d],['admin',a],['unassigned',u],['outside',x]]){check(ok(await f.c.from('assessments').select('id').eq('id',draft.id)).length,0,name+' cannot read draft');check(ok(await f.c.from('assessment_scores').select('id').eq('assessment_id',draft.id)).length,0,name+' cannot read draft scores')}
 await deny(s.c.from('assessments').update({status:'published'}).eq('id',draft.id).select('id').single(),'direct publish denied')
 for(const [name,f] of [['teacher',t],['director',d],['admin',a],['unassigned supervisor',u],['outside teacher',x]])await deny(release(f.c,draft.id),name+' cannot publish')
 await deny(release(createClient(url,pub,opts),draft.id),'anonymous cannot publish')
 check(ok(await release(s.c,draft.id)),draft.id,'authorized supervisor publishes complete approved assessment')
 await deny(release(s.c,draft.id),'already published result cannot be republished')
 await deny(add(s.c),'scores cannot be added after publication')
 check(ok(await t.c.from('assessment_scores').select('id').eq('assessment_id',draft.id)).length,2,'assigned teacher published scores')
 check(ok(await d.c.from('assessment_scores').select('id').eq('assessment_id',draft.id)).length,2,'director published scores')
 check(ok(await x.c.from('assessment_scores').select('id').eq('assessment_id',draft.id)).length,0,'outside published scores denied')
 check(ok(await a.c.from('assessment_scores').select('id').eq('assessment_id',draft.id)).length,0,'admin published scores denied')
 await deny(s.c.from('assessment_scores').update({score:1}).eq('id',row.id).select('id').single(),'published score immutable')
 await deny(s.c.from('assessments').update({feedback:'changed'}).eq('id',draft.id).select('id').single(),'published feedback immutable')
 const complete=(client,id)=>client.rpc('complete_supervision_assignment',{p_assignment_id:id})
 const close=(client,id)=>client.rpc('close_supervision_cycle',{p_cycle_id:id})
 const dc=ok(await d.c.from('supervision_cycles').insert({school_id:school,title:'Synthetic director self-assignment cycle',starts_on:'2026-12-01',ends_on:'2026-12-31'}).select('id').single()).id
 const da=ok(await d.c.from('supervision_assignments').insert({cycle_id:dc,teacher_id:t.id,supervisor_id:d.id}).select('id').single()).id
 const da2=ok(await d.c.from('supervision_assignments').insert({cycle_id:dc,teacher_id:t2.id,supervisor_id:s.id}).select('id').single()).id
 await deny(close(d.c,dc),'director cannot skip planned to closed')
 ok(await d.c.from('supervision_cycles').update({status:'active'}).eq('id',dc).select('id').single())
 await deny(close(d.c,dc),'cannot close when all teacher assignments are incomplete')
 await deny(complete(d.c,da),'no evidence, reflection or result yet')
 await deny(close(fd.c,dc),'foreign director cannot close cycle')
 await deny(close(a.c,dc),'admin cannot close a school cycle')
 await deny(close(createClient(url,pub,opts),dc),'anonymous cannot close cycle')
 await deny(complete(createClient(url,pub,opts),da),'anonymous cannot complete work')
 await deny(d.c.from('supervision_cycles').update({status:'closed'}).eq('id',dc).select('id').single(),'cannot bypass guarded closure by updating status directly')
 await deny(d.c.from('supervision_assignments').update({status:'completed'}).eq('id',da).select('id').single(),'cannot bypass required evidence by updating assignment status directly')
 async function submitEvidence(client,id){
  for(const [table,details] of [['lesson_plans',{external_url:'https://drive.google.com/file/d/Synthetic123/view'}],['teaching_videos',{external_url:'https://www.youtube.com/watch?v=Synthetic12',duration_seconds:100}]]){
   const row=ok(await client.from(table).insert({assignment_id:id,title:'Synthetic evidence',...details}).select('id').single())
   ok(await client.from(table).update({status:'submitted',external_share_confirmed:true}).eq('id',row.id).select('id').single())
  }
  const reflect=ok(await client.from('reflections').insert({assignment_id:id,body:'Synthetic reflection'}).select('id').single())
  ok(await client.from('reflections').update({status:'submitted'}).eq('id',reflect.id).select('id').single())
 }
 await submitEvidence(t.c,da)
 await deny(complete(d.c,da),'submitted evidence and reflection without published result are insufficient')
 const dd=ok(await create(d.c,{assignment_id:da,rubric_version:version,feedback:'Synthetic director feedback'}))
 check(dd.assessor_id,d.id,'same-school explicitly assigned director can evaluate')
 await deny(create(s.c,{assignment_id:da,rubric_version:version}),'other supervisor cannot score director-assigned work')
 for(const criterion_id of [c1.id,c2.id])ok(await add(d.c,{assessment_id:dd.id,criterion_id,rubric_version:version,score:4}))
 check(ok(await release(d.c,dd.id)),dd.id,'explicitly assigned director can publish')
 check(ok(await t.c.from('assessment_scores').select('id').eq('assessment_id',dd.id)).length,2,'teacher sees director result only after publication')
 await deny(complete(t.c,da),'teacher cannot mark their own supervision complete')
 await deny(complete(s.c,da),'unassigned supervisor cannot complete director work')
 await deny(complete(d.c,da2),'director cannot complete delegated work')
 check(ok(await complete(d.c,da)),da,'assigned director completes first teacher work')
 await deny(complete(d.c,da),'completed work cannot be completed twice')
 await deny(close(d.c,dc),'cannot close with one teacher still incomplete')
 await deny(t.c.from('reflections').insert({assignment_id:da,body:'Synthetic edit after completion'}),'completed work no longer accepts drafts')
 await submitEvidence(t2.c,da2)
 const dd2=ok(await create(s.c,{assignment_id:da2,rubric_version:version,feedback:'Synthetic delegated feedback'}))
 for(const criterion_id of [c1.id,c2.id])ok(await add(s.c,{assessment_id:dd2.id,criterion_id,rubric_version:version,score:4}))
 check(ok(await release(s.c,dd2.id)),dd2.id,'delegated supervisor publishes result')
 check(ok(await complete(s.c,da2)),da2,'delegated supervisor completes second teacher work')
 await deny(close(s.c,dc),'supervisor cannot close even after all teachers complete')
 check(ok(await close(d.c,dc)),dc,'director closes only once both teachers are complete')
 check(ok(await t2.c.from('supervision_cycles').select('status').eq('id',dc).single()).status,'closed','teacher can read closed cycle')
 check(ok(await t.c.from('assessment_scores').select('id').eq('assessment_id',dd.id)).length,2,'teacher retains access to published results')
 await deny(close(d.c,dc),'cannot close a cycle twice')
 await deny(d.c.from('supervision_cycles').update({status:'active'}).eq('id',dc).select('id').single(),'no direct reopening')
 console.log('Versioned assessment and cycle closure integration: '+checks+' checks passed')
}finally{for(const f of [t,s,d,a,u,x,t2,fd])await f.c.auth.signOut()}
