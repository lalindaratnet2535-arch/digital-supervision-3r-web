import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
const origins=new Set(['https://lalindaratnet2535-arch.github.io','http://127.0.0.1:4173','http://localhost:4173'])
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const schoolRoles=new Set(['director','supervisor','teacher'])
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
  if(Object.keys(body).some(k=>!['user_id','password','confirmed'].includes(k)))return reply(400,{code:'invalid_input'})
  const id=typeof body.user_id==='string'?body.user_id:''
  const password=typeof body.password==='string'?body.password:''
  if(!uuid.test(id)||body.confirmed!==true||password.length<12||new TextEncoder().encode(password).length>72||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))return reply(400,{code:'invalid_input'})
  // Resolve the target using the verified caller's RLS visibility, not request metadata.
  const target=await caller.from('user_roles').select('role,school_id,active').eq('user_id',id).maybeSingle()
  if(target.error||!target.data?.active||!target.data.school_id||!schoolRoles.has(target.data.role)||id===identity.data.user.id)return reply(403,{code:'target_denied'})
  const school=await caller.from('schools').select('id').eq('id',target.data.school_id).eq('active',true).maybeSingle()
  if(school.error||!school.data)return reply(403,{code:'target_denied'})
  const root=createClient(url,service,opts)
  const attempt={actor_id:identity.data.user.id,entity_table:'school_password_reset_requested',entity_id:id,action:'UPDATE'}
  const recent=await root.from('audit_logs').select('id',{head:true,count:'exact'}).eq('actor_id',attempt.actor_id).eq('entity_table',attempt.entity_table).gte('created_at',new Date(Date.now()-60_000).toISOString())
  if(recent.error||recent.count===null)return reply(503,{code:'audit_unavailable'})
  if(recent.count>=10)return reply(429,{code:'try_later'})
  const audited=await root.from('audit_logs').insert(attempt)
  if(audited.error)return reply(503,{code:'audit_unavailable'})
  const result=await root.auth.admin.updateUserById(id,{password})
  if(result.error||result.data.user?.id!==id)return reply(409,{code:'reset_failed'})
  // Do not expose any auth data or passwords in the response or audit log.
  await root.from('audit_logs').insert({...attempt,entity_table:'school_password_reset_completed'})
  return reply(200,{ok:true})
 }catch{return reply(500,{code:'request_failed'})}
})
