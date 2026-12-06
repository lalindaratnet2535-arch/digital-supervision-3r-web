import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
import {readReport,reportGroups,readReportAssignments,scopedAssignmentIds} from '../src/reportMetrics.ts'
import {currentCalendarMonth,monthBounds,offsetMonth,readCalendar} from '../src/supervisionCalendar.ts'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic report school'}).select('id').single()).id
const outside=ok(await root.from('schools').insert({name:'Synthetic report outside'}).select('id').single()).id
async function fixture(role,school_id){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa1!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,role,school_id,supervisor_position:(role==='supervisor')?'academic_head':null}));const c=createClient(url,pub,opts);ok(await c.auth.signInWithPassword({email,password}));return {id,c}}
const t=await fixture('teacher',school),s=await fixture('supervisor',school),d=await fixture('director',school),a=await fixture('admin',null),u=await fixture('teacher',school),x=await fixture('teacher',outside),y=await fixture('supervisor',outside)
async function assignment(sc,teacher,supervisor){const cycle=ok(await root.from('supervision_cycles').insert({school_id:sc,title:'Synthetic report cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id;return ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:teacher,supervisor_id:supervisor}).select('id').single()).id}
const own=await assignment(school,t.id,s.id),foreign=await assignment(outside,x.id,y.id)
for(const id of [own,foreign]){
 ok(await root.from('lesson_plans').insert([{assignment_id:id,title:'Synthetic submitted plan',status:'submitted'},{assignment_id:id,title:'Synthetic draft plan',status:'draft'}]))
 ok(await root.from('teaching_videos').insert({assignment_id:id,title:'Synthetic submitted video',duration_seconds:30,status:'submitted'}))
 ok(await root.from('reflections').insert({assignment_id:id,body:'Synthetic submitted reflection',status:'submitted'}))
 ok(await root.from('development_plans').insert([{assignment_id:id,goal:'Synthetic planned goal',status:'planned'},{assignment_id:id,goal:'Synthetic completed goal',status:'completed'}]))
}
const rubric='SYNTHETIC-REPORT-'+randomUUID()
ok(await root.from('assessment_criteria').insert({rubric_version:rubric,code:'T01',label:'Synthetic criterion'}))
ok(await root.from('assessments').insert([{assignment_id:own,assessor_id:s.id,rubric_version:rubric,status:'published'},{assignment_id:own,assessor_id:s.id,rubric_version:rubric,status:'draft'},{assignment_id:foreign,assessor_id:y.id,rubric_version:rubric,status:'published'}]))
let checks=0
const check=(v,e,label)=>{assert.equal(v,e,label);checks++;console.log('PASS '+label)}
try{
 for(const [role,f] of [['teacher',t],['supervisor',s],['director',d]]){
 const report=await readReport(f.c,role)
 for(const id of ['assigned','plan','video','reflection','published','idp-planned','idp-completed'])check(report[id],1,role+' scoped '+id)
 check(report['in-progress'],0,role+' zero count preserved')
 check(report['draft-plan'],role==='teacher'?1:undefined,role+' draft visibility')
 check(report['draft-assessment'],role==='supervisor'?1:undefined,role+' assessment draft visibility')
 }
 const unassigned=await readReport(u.c,'teacher');for(const id of ['assigned','plan','published','idp-completed'])check(unassigned[id],0,'unassigned '+id)
 const outsideReport=await readReport(x.c,'teacher');check(outsideReport.plan,1,'outside sees own plan only');check(outsideReport.published,1,'outside sees own published result only')
 const admin=await readReport(a.c,'admin');check(admin.plan,undefined,'admin has no teaching metric');check(admin.published,undefined,'admin has no result metric')
 for(const m of reportGroups('admin').flatMap(g=>g.metrics)){let q=root.from(m.table).select('id',{count:'exact',head:true});for(const f of m.filters)q=q.eq(f.column,f.value);const result=await q;assert(!result.error);check(admin[m.id],result.count,'admin scoped '+m.id)}
 const scopeOther=await assignment(school,u.id,s.id)
 ok(await root.from('lesson_plans').insert({assignment_id:scopeOther,title:'Synthetic other scoped plan',status:'submitted'}))
 const options=await readReportAssignments(d.c)
 assert.deepEqual(new Set(options.map(row=>row.id)),new Set([own,scopeOther]))
 assert(options.every(row=>typeof row.cycle?.title==='string'&&typeof row.teacher?.display_name==='string'),'scope labels visible to director')
 check(options.some(row=>row.id===foreign),false,'director scope omits other school')
 const chosen=options.find(row=>row.id===own)
 const ids=scopedAssignmentIds(options,{cycleId:chosen.cycle_id,teacherId:t.id})
 assert.deepEqual(ids,[own])
 const result=await readReport(d.c,'director',ids)
 check(result.assigned,1,'single selected assignment')
 check(result.plan,1,'selected assignment plans only')
 check(result.published,1,'selected assignment results only')
 check((await readReport(d.c,'director',[foreign])).assigned,0,'RLS still denies foreign assignment even when passed directly')
 check((await readReport(d.c,'director',[])).plan,0,'empty scope does not return overall totals')
 check((await readReportAssignments(t.c)).length,1,'teacher scope limited to own assignments')
 check((await readReportAssignments(s.c)).some(row=>row.id===foreign),false,'supervisor scope omits unassigned work')
 check(currentCalendarMonth(new Date('2026-12-31T17:30:00Z')),'2027-01','calendar uses Bangkok month boundary')
 check(monthBounds('2028-02').end,'2028-02-29','calendar leap-month end')
 check(offsetMonth('2026-12',1),'2027-01','calendar next month across year')
 assert.throws(()=>monthBounds('2026-13'))
 const spanning=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic month-spanning cycle',starts_on:'2026-11-30',ends_on:'2026-12-02',status:'planned'}).select('id').single()).id
 const directorCalendar=await readCalendar(d.c,'2026-12')
 check(directorCalendar.some(c=>c.id===spanning),true,'same-school overlapping cycle shown to director')
 check(directorCalendar.length,3,'other-school cycle omitted')
 check((await readCalendar(t.c,'2026-12')).length,1,'teacher calendar limited to assigned cycle')
 check((await readCalendar(s.c,'2026-12')).length,2,'supervisor calendar limited to assigned cycles')
 check((await readCalendar(a.c,'2026-12')).length,0,'admin calendar cannot read school cycles')
 check((await readCalendar(t.c,'2027-01')).length,0,'out-of-month cycle omitted')
 const bad={from(){throw Error('synthetic network failure')}};const failed=await readReport(bad,'teacher');check(Object.values(failed).every(n=>n===null),true,'errors are not displayed as zero')
 console.log('Reporting dashboard integration: '+checks+' checks passed')
}finally{for(const f of [t,s,d,a,u,x,y])await f.c.auth.signOut()}
