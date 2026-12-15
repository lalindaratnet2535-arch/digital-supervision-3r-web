import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('API fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
let checks=0
const check=(v,e,label)=>{assert.equal(v,e,label);checks++;console.log('PASS '+label)}
const deny=async (req,label)=>check(Boolean((await req).error),true,label)
const school=ok(await root.from('schools').insert({name:'Synthetic existing school'}).select('id').single()).id
const inactive=ok(await root.from('schools').insert({name:'Synthetic inactive school',active:false}).select('id').single()).id
async function auth(){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;const c=createClient(url,pub,opts);ok(await c.auth.signInWithPassword({email,password}));return {id,c,email}}
async function user(role,school_id,active=true){const u=await auth();ok(await root.from('profiles').insert({id:u.id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:u.id,role,school_id,active,supervisor_position:(role==='supervisor')?'academic_head':null}));return u}
const admin=await user('admin',null),director=await user('director',school),teacher=await user('teacher',school),supervisor=await user('supervisor',school),disabled=await user('admin',null,false),unlinked=await auth(),bad=await auth(),outsider=await user('teacher',inactive)
const anon=createClient(url,pub,opts)
const args={p_user_id:unlinked.id,p_display_name:'Synthetic linked',p_school_id:school,p_role:'teacher'}
const link=(c,a=args)=>c.rpc('link_school_account',a)
const emailArgs={p_email:bad.email,p_display_name:'Synthetic email linked',p_school_id:school,p_role:'supervisor'}
const emailLink=(c,a=emailArgs)=>c.rpc('link_school_account_by_email',a)
try{
 await deny(emailLink(teacher.c),'teacher email lookup denied')
 await deny(emailLink(director.c),'director email lookup denied')
 await deny(emailLink(disabled.c),'inactive admin email lookup denied')
 await deny(emailLink(anon),'anonymous email lookup denied')
 await deny(emailLink(admin.c,{...emailArgs,p_email:'nonexistent-'+randomUUID()+'@example.test'}),'unknown email denied')
 await deny(emailLink(admin.c,{...emailArgs,p_role:'admin'}),'admin role escalation denied via email')
 await deny(emailLink(admin.c,{...emailArgs,p_school_id:inactive}),'inactive school denied via email')
 check(ok(await root.from('profiles').select('id').eq('id',bad.id)).length,0,'failed email binding no partial profile')
 const pending=ok(await root.auth.admin.createUser({email:randomUUID()+'@example.test',password:randomBytes(32).toString('hex')+'Aa1!',email_confirm:false})).user
 await deny(emailLink(admin.c,{...emailArgs,p_email:pending.email}),'unconfirmed email denied')
 check(ok(await emailLink(admin.c,{...emailArgs,p_email:' '+bad.email.toUpperCase()+' '})),bad.id,'email linking resolves existing UUID')
 check(ok(await bad.c.from('user_roles').select('role,school_id').eq('user_id',bad.id).single()).role,'supervisor','email linked account reads correct role')
 await deny(emailLink(admin.c),'email already linked denied')
 await deny(emailLink(admin.c,{...emailArgs,p_email:admin.email}),'existing administrator cannot be linked')
 await deny(teacher.c.from('schools').insert({name:'Denied'}),'teacher cannot create school')
 await deny(director.c.from('schools').insert({name:'Denied'}),'director cannot create school')
 await deny(disabled.c.from('schools').insert({name:'Denied'}),'inactive admin cannot create school')
 await deny(anon.from('schools').insert({name:'Denied'}),'anonymous school create denied')
 const added=ok(await admin.c.from('schools').insert({name:'Synthetic new school'}).select('id,active').single());check(added.active,true,'admin creates active school')
 await deny(admin.c.from('schools').update({active:false}).eq('id',added.id),'school deactivate not granted')
 await deny(teacher.c.from('profiles').insert({id:unlinked.id,display_name:'Denied'}),'teacher profile insert denied')
 await deny(teacher.c.from('user_roles').insert({user_id:teacher.id,school_id:school,role:'admin'}),'direct role escalation denied')
 await deny(link(teacher.c),'teacher link denied')
 await deny(link(director.c),'director link denied')
 await deny(link(disabled.c),'inactive admin link denied')
 await deny(link(anon),'anonymous link denied')
 await deny(link(admin.c,{...args,p_role:'admin'}),'admin cannot create another admin through RPC')
 await deny(link(admin.c,{...args,p_school_id:inactive}),'inactive school rejected')
 check(ok(await root.from('profiles').select('id').eq('id',unlinked.id)).length,0,'failed onboarding rolled back profile')
 await deny(link(admin.c,{...args,p_user_id:randomUUID()}),'nonexistent auth UUID rejected')
 check(ok(await link(admin.c)),unlinked.id,'admin links existing auth account')
 check(ok(await unlinked.c.from('user_roles').select('role').eq('user_id',unlinked.id).single()).role,'teacher','new teacher reads own role')
 await deny(link(admin.c,{...args,p_role:'director'}),'existing role cannot be replaced')
 await deny(admin.c.from('user_roles').update({role:'director'}).eq('user_id',unlinked.id),'direct role change denied')
 await deny(admin.c.from('user_roles').insert({user_id:unlinked.id,role:'admin',school_id:null}),'direct admin creation denied')
 const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic reflection cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
 const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:teacher.id,supervisor_id:supervisor.id}).select('id').single()).id
 const row=ok(await teacher.c.from('reflections').insert({assignment_id:assignment,body:'Synthetic reflection'}).select('id,status').single())
 check(row.status,'draft','reflection draft')
 check(ok(await supervisor.c.from('reflections').select('id').eq('id',row.id)).length,0,'supervisor cannot see draft')
 await deny(unlinked.c.from('reflections').update({status:'submitted'}).eq('id',row.id).select('id').single(),'unassigned teacher cannot submit')
 await deny(outsider.c.from('reflections').update({status:'submitted'}).eq('id',row.id).select('id').single(),'other school cannot submit')
 await deny(supervisor.c.from('reflections').update({status:'submitted'}).eq('id',row.id).select('id').single(),'supervisor cannot submit')
 check(ok(await teacher.c.from('reflections').update({status:'submitted'}).eq('id',row.id).select('status').single()).status,'submitted','teacher submits own reflection')
 check(ok(await supervisor.c.from('reflections').select('id').eq('id',row.id)).length,1,'assigned supervisor reads submitted reflection')
 check(ok(await director.c.from('reflections').select('id').eq('id',row.id)).length,1,'director reads submitted reflection')
 check(ok(await admin.c.from('reflections').select('id').eq('id',row.id)).length,0,'admin cannot read reflection content')
 await deny(teacher.c.from('reflections').update({body:'changed'}).eq('id',row.id).select('id').single(),'submitted body immutable')
 await deny(teacher.c.from('reflections').update({status:'draft'}).eq('id',row.id).select('id').single(),'cannot reopen submitted reflection')
 const next=ok(await teacher.c.from('reflections').insert({assignment_id:assignment,body:'Synthetic later draft'}).select('id').single()).id
 ok(await root.from('supervision_cycles').update({status:'closed'}).eq('id',cycle))
 await deny(teacher.c.from('reflections').update({status:'submitted'}).eq('id',next).select('id').single(),'closed cycle submission denied')
 const access=(client,target,action,schoolId=null,role=null)=>client.rpc('manage_school_account_access',{p_user_id:target,p_action:action,p_school_id:schoolId,p_role:role})
 await deny(access(anon,teacher.id,'disable'),'anonymous cannot manage access')
 await deny(access(director.c,teacher.id,'disable'),'director cannot manage access')
 await deny(access(teacher.c,supervisor.id,'disable'),'teacher cannot manage access')
 await deny(access(disabled.c,teacher.id,'disable'),'inactive admin cannot manage access')
 await deny(access(admin.c,admin.id,'disable'),'cannot disable own admin')
 await deny(access(admin.c,disabled.id,'assign',school,'teacher'),'cannot change another admin')
 await deny(access(admin.c,unlinked.id,'assign',school,'admin'),'cannot grant admin role')
 await deny(access(admin.c,unlinked.id,'assign',inactive,'teacher'),'inactive school cannot be assigned')
 check((await access(admin.c,teacher.id,'assign',added.id,'teacher')).error?.code,'23514','historical account cannot move to a new school')
 check((await access(admin.c,teacher.id,'assign',school,'director')).error?.code,'23514','historical account cannot change role')
 check(ok(await access(admin.c,teacher.id,'disable')),teacher.id,'admin removes app access')
 check(ok(await teacher.c.from('reflections').select('id').eq('id',row.id)).length,0,'disabled account loses evidence access even with existing session')
 check(ok(await root.from('reflections').select('id').eq('id',row.id)).length,1,'history retained')
 check(ok(await access(admin.c,teacher.id,'assign',school,'teacher')),teacher.id,'admin restores original role')
 check(ok(await teacher.c.from('reflections').select('id').eq('id',row.id)).length,1,'history remains visible to restored teacher')
 check(ok(await access(admin.c,unlinked.id,'assign',added.id,'supervisor')),unlinked.id,'account with no history can move and change role')
 const moved=ok(await root.from('user_roles').select('role,school_id,active,supervisor_position').eq('user_id',unlinked.id).single())
 check(moved.school_id,added.id,'new school saved')
 check(moved.role,'supervisor','new role saved')
 check(moved.supervisor_position,null,'new supervisor requires explicit position')
 console.log('Admin onboarding and reflection integration: '+checks+' checks passed (isolated local stack)')
}finally{for(const u of [admin,director,teacher,supervisor,disabled,unlinked,bad,outsider])await u.c.auth.signOut()}
