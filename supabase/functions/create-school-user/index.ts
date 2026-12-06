import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
const origins=new Set(['https://lalindaratnet2535-arch.github.io','http://127.0.0.1:4173','http://localhost:4173'])
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const allowedRoles=new Set(['director','supervisor','teacher'])
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('Origin')
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version'}
 if(origin&&origins.has(origin))headers['Access-Control-Allow-Origin']=origin
 const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers})
 if(origin&&!origins.has(origin))return reply(403,{code:'origin_denied'})
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{code:'method_denied'})
 const bearer=req.headers.get('Authorization')||''
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(bearer))return reply(401,{code:'authentication_required'})
 try{
  const url=Deno.env.get('SUPABASE_URL'),pub=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if(!url||!pub||!service)return reply(503,{code:'configuration_error'})
  const caller=createClient(url,pub,{...opts,global:{headers:{Authorization:bearer}}})
  const identity=await caller.auth.getUser(bearer.slice(7))
  if(identity.error||!identity.data.user||identity.data.user.is_anonymous)return reply(401,{code:'authentication_required'})
  const role=await caller.from('user_roles').select('role,active,school_id').eq('user_id',identity.data.user.id).single()
  if(role.error||role.data?.role!=='admin'||role.data.active!==true||role.data.school_id!==null)return reply(403,{code:'admin_required'})
  if(!req.headers.get('content-type')?.includes('application/json'))return reply(415,{code:'invalid_content_type'})
  const raw=await req.text()
  if(raw.length>4096)return reply(413,{code:'request_too_large'})
  let body:Record<string,unknown>
  try{body=JSON.parse(raw);if(!body||Array.isArray(body)||typeof body!=='object')throw Error('invalid')}catch{return reply(400,{code:'invalid_input'})}
  if(Object.keys(body).some(k=>!['email','password','display_name','school_id','role','test_account_confirmed'].includes(k)))return reply(400,{code:'invalid_input'})
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():''
  const password=typeof body.password==='string'?body.password:''
  const name=typeof body.display_name==='string'?body.display_name.trim():''
  const schoolId=typeof body.school_id==='string'?body.school_id:''
  const targetRole=typeof body.role==='string'?body.role:''
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<12||new TextEncoder().encode(password).length>72||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)||!name||name.length>150||!uuid.test(schoolId)||!allowedRoles.has(targetRole)||body.test_account_confirmed!==true)return reply(400,{code:'invalid_input'})
  const school=await caller.from('schools').select('id').eq('id',schoolId).eq('active',true).maybeSingle()
  if(school.error||!school.data)return reply(400,{code:'school_unavailable'})
  // Service-role client is only used for the official Auth Admin createUser API.
  // Role binding uses the caller's JWT and the already-tested invoker RPC with RLS.
  const root=createClient(url,service,opts)
  const created=await root.auth.admin.createUser({email,password,email_confirm:true})
  if(created.error||!created.data.user)return reply(409,{code:'auth_create_failed'})
  const uid=created.data.user.id
  // Do not delete an Auth user on an ambiguous network error. A partially created
  // account has no application role; the admin can recover via the existing UUID form.
  try{
   const linked=await caller.rpc('link_school_account',{p_user_id:uid,p_display_name:name,p_school_id:schoolId,p_role:targetRole})
   if(!linked.error&&linked.data===uid)return reply(201,{ok:true,user_id:uid})
  }catch{/* fail closed; never log credentials */}
  return reply(409,{code:'link_incomplete',user_id:uid})
 }catch{return reply(500,{code:'request_failed'})}
})
