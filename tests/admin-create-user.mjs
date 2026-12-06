import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opt={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opt)
const ok=r=>{if(r.error)throw Error('fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic account UI school'}).select('id').single()).id
const schoolIds=[school]
for(let i=1;i<8;i++)schoolIds.push(ok(await root.from('schools').insert({name:'Synthetic school '+i+' '+randomUUID()}).select('id').single()).id)
const inactive=ok(await root.from('schools').insert({name:'Synthetic inactive account school',active:false}).select('id').single()).id
const password=()=>randomBytes(20).toString('hex')+'Aa1!'
async function fixture(role,school_id,active=true){const email=randomUUID()+'@example.test',pass=password();const id=ok(await root.auth.admin.createUser({email,password:pass,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,role,school_id,active,supervisor_position:(role==='supervisor')?'academic_head':null}));const c=createClient(url,pub,opt);const s=ok(await c.auth.signInWithPassword({email,password:pass}));return {c,token:s.session.access_token}}
const admin=await fixture('admin',null),teacher=await fixture('teacher',school),director=await fixture('director',school),disabled=await fixture('admin',null,false)
const payload={email:randomUUID()+'@example.test',password:password(),display_name:'Synthetic new account',school_id:school,role:'teacher',test_account_confirmed:true}
let checks=0
async function call(token,body,origin='http://127.0.0.1:4173'){const h={apikey:pub,'Content-Type':'application/json',Origin:origin};if(token)h.Authorization='Bearer '+token;const res=await fetch(url+'/functions/v1/create-school-user',{method:'POST',headers:h,body:JSON.stringify(body)});let data={};try{data=await res.json()}catch{}return {status:res.status,data}}
function check(v,e,label){assert.equal(v,e,label);checks++;console.log('PASS '+label)}
try{
 const denied=await call(null,payload);check(denied.status===401||denied.status===403,true,'anonymous rejected')
 const forged=await call('invalid.token.value',payload);check(forged.status===401||forged.status===403,true,'invalid JWT rejected')
 check((await call(teacher.token,payload)).status,403,'teacher denied')
 check((await call(director.token,payload)).status,403,'director denied')
 check((await call(disabled.token,payload)).status,403,'inactive admin denied')
 check((await call(admin.token,payload,'https://evil.example')).status,403,'foreign origin denied')
 check((await call(admin.token,{...payload,role:'admin'})).status,400,'new admin denied')
 check((await call(admin.token,{...payload,school_id:inactive})).status,400,'inactive school denied')
 check((await call(admin.token,{...payload,password:'short'})).status,400,'weak password denied')
 check((await call(admin.token,{...payload,test_account_confirmed:false})).status,400,'attestation required')
 for(const role of ['teacher','supervisor','director']){
  const data={...payload,email:randomUUID()+'@example.test',password:password(),role}
  const created=await call(admin.token,data);check(created.status,201,'admin creates '+role);check(created.data.ok,true,'creation success response')
  const newClient=createClient(url,pub,opt);try{const auth=ok(await newClient.auth.signInWithPassword({email:data.email,password:data.password}));check(auth.user.id,created.data.user_id,'actual login '+role);const row=ok(await newClient.from('user_roles').select('role,school_id,active').eq('user_id',auth.user.id).single());check(row.role,role,'correct role '+role);check(row.school_id,school,'correct school '+role);check(row.active,true,'active '+role);check((await call(admin.token,data)).status,409,'duplicate account denied '+role)}finally{await newClient.auth.signOut()}
 }
 const createdIds=new Set()
 for(const [i,schoolId] of schoolIds.entries()){
  for(const role of ['director','supervisor','teacher']){
   const data={...payload,email:'test_'+randomBytes(12).toString('hex')+'@users.edumentor.invalid',password:password(),school_id:schoolId,role}
   const created=await call(admin.token,data)
   check(created.status,201,'school '+(i+1)+' creates '+role)
   check(createdIds.has(created.data.user_id),false,'distinct Auth UID')
   createdIds.add(created.data.user_id)
   const c=createClient(url,pub,opt)
   try{
    const u=ok(await c.auth.signInWithPassword({email:data.email,password:data.password})).user
    check(u.id,created.data.user_id,'correct credentials')
    const row=ok(await c.from('user_roles').select('role,school_id,active').eq('user_id',u.id).single())
    check(row.school_id,schoolId,'correct assigned school')
    check(row.role,role,'correct school role')
    check(row.active,true,'active school account')
    const foreign=schoolIds[(i+1)%schoolIds.length]
    check(ok(await c.from('schools').select('id').eq('id',foreign)).length,0,'foreign school hidden')
   }finally{await c.auth.signOut()}
  }
 }
 check(createdIds.size,24,'24 unique school accounts across eight synthetic schools')
 console.log('Admin Edge Function integration: '+checks+' checks passed')
}finally{for(const x of [admin,teacher,director,disabled])await x.c.auth.signOut()}
