// Run only from a private local terminal using a gitignored environment file.
// Creates synthetic preview identities through the supported Supabase Auth Admin API.
// Refuses nonempty target; never logs keys, passwords, tokens or email data.
import {createClient} from '@supabase/supabase-js'
import assert from 'node:assert/strict'
const env=process.env,url='https://ejnbplfnxbjgfjirmkbf.supabase.co'
const roles=['admin','director','supervisor','teacher']
assert(env.PREVIEW_PROVISION_CONFIRM==='CREATE_SYNTHETIC_ACCOUNTS','Explicit preview confirmation required')
assert(env.PREVIEW_SUPABASE_URL===url,'Expected exact project URL')
const key=env.PREVIEW_SUPABASE_SECRET_KEY,pub=env.PREVIEW_SUPABASE_PUBLISHABLE_KEY
assert(key&&pub?.startsWith('sb_publishable_'),'Local server and publishable keys required')
const passwords=roles.map(r=>env['PREVIEW_PASSWORD_'+r.toUpperCase()])
assert(passwords.every(p=>typeof p==='string'&&p.length>=16),'Each password must have at least 16 characters')
assert(new Set(passwords).size===roles.length,'Use different passwords for all accounts')
const opt={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin=createClient(url,key,opt)
const ok=(r,label)=>{if(r.error)throw new Error(label+' failed ('+(r.error.code||r.error.status||'unknown')+')');return r.data}
const run=async()=>{
 const existing=ok(await admin.auth.admin.listUsers({page:1,perPage:1}),'Check existing users')
 assert(existing.users.length===0,'Refusing to provision: project has Auth users')
 for(const table of ['schools','profiles','user_roles','supervision_cycles','supervision_assignments']){
  const res=await admin.from(table).select('id',{head:true,count:'exact'});ok(res,'Check '+table);assert(res.count===0,'Refusing nonempty preview tables')
 }
 const school=ok(await admin.from('schools').insert({name:'โรงเรียนจำลอง EduMentor — ไม่ใช่ข้อมูลวิจัย'}).select('id').single(),'Create synthetic school')
 const users={}
 for(const [i,role] of roles.entries()){
  const email='edumentor-'+role+'@example.com'
  const created=ok(await admin.auth.admin.createUser({email,password:passwords[i],email_confirm:true}),'Create '+role)
  const id=created.user.id;users[role]={id,email}
  ok(await admin.from('profiles').insert({id,display_name:'บัญชีทดสอบ '+role}),'Profile '+role)
  ok(await admin.from('user_roles').insert({user_id:id,role,school_id:role==='admin'?null:school.id}),'Role '+role)
  console.log('Created synthetic '+role+' (credentials not logged)')
 }
 const starts=new Date(),ends=new Date(starts);ends.setUTCDate(ends.getUTCDate()+30)
 const cycle=ok(await admin.from('supervision_cycles').insert({school_id:school.id,title:'รอบนิเทศจำลอง',starts_on:starts.toISOString().slice(0,10),ends_on:ends.toISOString().slice(0,10),status:'active'}).select('id').single(),'Create synthetic cycle')
 ok(await admin.from('supervision_assignments').insert({cycle_id:cycle.id,teacher_id:users.teacher.id,supervisor_id:users.supervisor.id}),'Assign synthetic users')
 for(const [i,role] of roles.entries()){
  const c=createClient(url,pub,opt),u=users[role]
  try{const signed=ok(await c.auth.signInWithPassword({email:u.email,password:passwords[i]}),'Hosted login '+role);assert(signed.user.id===u.id,'User identity mismatch')
   const actual=ok(await c.from('user_roles').select('role,active').eq('user_id',u.id).single(),'Read role '+role);assert(actual.role===role&&actual.active,'Role mismatch')
   console.log('PASS hosted Auth and role lookup: '+role)
  }finally{await c.auth.signOut()}
 }
 console.log('Preview provisioning complete. Remove local environment file securely; disable demo accounts before any real data.')
}
run().catch(()=>{console.error('Provisioning stopped. Check the dashboard for partial synthetic records before retrying; do not blindly rerun. No credentials printed.');process.exitCode=1})
