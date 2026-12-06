import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {randomBytes,randomUUID} from 'node:crypto'

const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const root=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('Local fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
const pass=()=>randomBytes(19).toString('hex')+'Aa1!'
const school=ok(await root.from('schools').insert({name:'Synthetic password reset school'}).select('id').single()).id
const inactive=ok(await root.from('schools').insert({name:'Synthetic inactive password reset school',active:false}).select('id').single()).id
async function account(role,school_id,active=true){
 const email=randomUUID()+'@example.test',password=pass()
 const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id
 ok(await root.from('profiles').insert({id,display_name:'Synthetic reset '+role}))
 ok(await root.from('user_roles').insert({user_id:id,role,school_id,active}))
 const c=createClient(url,pub,opts),token=ok(await c.auth.signInWithPassword({email,password})).session.access_token
 return {id,email,password,c,token}
}
const a=await account('admin',null),admin2=await account('admin',null),disabledAdmin=await account('admin',null,false),t=await account('teacher',school),d=await account('director',school),s=await account('supervisor',school),disabled=await account('teacher',school,false),out=await account('teacher',inactive)
const candidate=pass()
const invoke=async(token,body={user_id:t.id,password:candidate,confirmed:true},origin)=>{
 const headers={'apikey':pub,'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 if(origin)headers.Origin=origin
 return fetch(url+'/functions/v1/reset-school-password',{method:'POST',headers,body:JSON.stringify(body)})
}
const denied=async(p,expected)=>{
 const r=await p
 assert.equal(r.status,expected)
 assert(!((await r.text()).includes(candidate)),'server cannot echo a password')
}
try{
 const unauth=await invoke(null);assert([401,403].includes(unauth.status),'anonymous rejected')
 await denied(invoke(disabledAdmin.token),403)
 await denied(invoke(d.token),403)
 await denied(invoke(s.token),403)
 await denied(invoke(t.token),403)
 await denied(invoke(a.token,{user_id:a.id,password:candidate,confirmed:true}),403)
 await denied(invoke(a.token,{user_id:admin2.id,password:candidate,confirmed:true}),403)
 await denied(invoke(a.token,{user_id:disabled.id,password:candidate,confirmed:true}),403)
 await denied(invoke(a.token,{user_id:out.id,password:candidate,confirmed:true}),403)
 await denied(invoke(a.token,{user_id:randomUUID(),password:candidate,confirmed:true}),403)
 await denied(invoke(a.token,{user_id:t.id,password:'too-short',confirmed:true}),400)
 await denied(invoke(a.token,{user_id:t.id,password:candidate,confirmed:false}),400)
 await denied(invoke(a.token,{user_id:t.id,password:candidate,confirmed:true,role:'admin'}),400)
 await denied(invoke(a.token,undefined,'https://untrusted.example'),403)
 const before=ok(await root.from('user_roles').select('role,school_id,active').eq('user_id',t.id).single())
 const r=await invoke(a.token)
 assert.equal(r.status,200)
 assert.deepEqual(await r.json(),{ok:true})
 const client=createClient(url,pub,opts)
 assert((await client.auth.signInWithPassword({email:t.email,password:t.password})).error,'old credential rejected')
 assert.equal(ok(await client.auth.signInWithPassword({email:t.email,password:candidate})).user.id,t.id)
 await client.auth.signOut()
 assert.equal(ok(await client.auth.signInWithPassword({email:admin2.email,password:admin2.password})).user.id,admin2.id,'other account unchanged')
 await client.auth.signOut()
 assert.deepEqual(ok(await root.from('user_roles').select('role,school_id,active').eq('user_id',t.id).single()),before)
 const audit=ok(await root.from('audit_logs').select('actor_id,entity_id,entity_table,action').eq('entity_id',t.id).like('entity_table','school_password_reset_%'))
 assert.equal(audit.length,2)
 assert(audit.every(row=>row.actor_id===a.id&&row.action==='UPDATE'))
 assert(!JSON.stringify(audit).includes(candidate))
 console.log('PASS admin-only school-account password reset with active school scope, audit, and new credential login')
}finally{for(const u of [a,admin2,disabledAdmin,t,d,s,disabled,out])await u.c.auth.signOut()}
