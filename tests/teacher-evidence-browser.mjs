import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const opts={auth:{persistSession:false,autoRefreshToken:false}}
const root=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('synthetic fixture failed: '+(r.error.code||!!r.error));return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic evidence school'}).select('id').single()).id
const foreign=ok(await root.from('schools').insert({name:'Synthetic outside school'}).select('id').single()).id
async function actor(role,school_id){
 const email=randomUUID()+'@example.test',password=randomBytes(24).toString('hex')+'Aa1!'
 const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id
 ok(await root.from('profiles').insert({id,display_name:'Synthetic evidence '+role}))
 ok(await root.from('user_roles').insert({user_id:id,role,school_id,supervisor_position:role==='supervisor'?'academic_head':null}))
 const c=createClient(url,pub,opts);ok(await c.auth.signInWithPassword({email,password}))
 return {id,email,password,c}
}
const t=await actor('teacher',school),s=await actor('supervisor',school),x=await actor('teacher',foreign),d=await actor('director',school)
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic submit PDF cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment_id=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const blank=ok(await t.c.from('lesson_plans').insert({assignment_id,title:'Synthetic missing-file draft'}).select('id').single()).id
const rpc=(client,p_plan_id)=>client.rpc('submit_lesson_plan_pdf',{p_plan_id})
assert((await rpc(t.c,blank)).error,'cannot submit without PDF')
assert((await rpc(s.c,blank)).error,'supervisor cannot submit for teacher')
assert((await rpc(x.c,blank)).error,'outside teacher cannot submit')
const browser=await chromium.launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const p=await ctx.newPage()
 await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
 await p.locator('#email').fill(t.email);await p.locator('#password').fill(t.password)
 await p.locator('.login-form button[type=submit],.login-form button:not([type])').first().click()
 await p.getByRole('button',{name:/แผนการจัดการเรียนรู้.*ดูรายละเอียด/}).click({timeout:30000})
 await p.getByRole('heading',{name:'หลักฐานการนิเทศผ่านลิงก์',exact:true}).waitFor()
 await p.getByRole('region',{name:'ข้อมูลผู้รับการนิเทศ',exact:true}).getByText('Synthetic evidence teacher',{exact:true}).waitFor()
 const reflection=p.locator('#work-reflections')
 await reflection.getByLabel('ข้อความบันทึกหลังสอน',{exact:true}).fill('Synthetic typed reflection')
 await reflection.getByRole('button',{name:'บันทึกฉบับร่าง',exact:true}).click()
 await reflection.getByText('บันทึกการสะท้อนคิดเป็นฉบับร่างแล้ว',{exact:true}).waitFor()
 await reflection.getByRole('button',{name:'แก้ไขฉบับร่าง',exact:true}).click()
 await reflection.getByLabel('แก้ไขบันทึกฉบับร่าง',{exact:true}).fill('Synthetic reflection revised before submission')
 await reflection.getByRole('button',{name:'บันทึกฉบับร่าง',exact:true}).click()
 await reflection.getByText('Synthetic reflection revised before submission',{exact:true}).waitFor()
 await reflection.getByRole('button',{name:'ส่งบันทึกสะท้อนคิด',exact:true}).click()
 await reflection.getByRole('button',{name:'ยืนยันส่งบันทึก',exact:true}).click()
 await reflection.getByText('ส่งบันทึกสะท้อนคิดแล้ว',{exact:true}).waitFor()
 assert.equal(ok(await s.c.from('reflections').select('body').eq('assignment_id',assignment_id).single()).body,'Synthetic reflection revised before submission')

 await p.locator('#evidence-title').fill('Synthetic private PDF')
 await p.locator('#plan-notes').fill('Synthetic learning goals')
 await p.locator('#evidence-pdf').setInputFiles({name:'preview.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF\n')})
 await p.getByRole('button',{name:'บันทึกหลักฐานฉบับร่าง',exact:true}).click()
 await p.getByText('แนบ PDF ในฉบับร่างแล้ว กรุณาตรวจและกดยืนยันส่ง',{exact:true}).waitFor()
 const row=ok(await t.c.from('lesson_plans').select('id,object_path,notes').eq('title','Synthetic private PDF').single())
 assert.equal(row.notes,'Synthetic learning goals')
 const download=c=>c.storage.from('lesson-plans').download(row.object_path)
 assert((await download(s.c)).error,'supervisor cannot download draft')
 assert((await download(x.c)).error,'outside teacher cannot download')
 const card=p.locator('article.rounded-xl').filter({has:p.getByText('Synthetic private PDF',{exact:true})})
 await card.getByRole('checkbox').check()
 await card.getByRole('button',{name:'ยืนยันส่ง PDF',exact:true}).click()
 await card.getByText('ส่งหลักฐานให้ผู้นิเทศแล้ว',{exact:true}).waitFor()
 assert.equal(ok(await s.c.from('lesson_plans').select('status').eq('id',row.id).single()).status,'submitted')
 assert(await (ok(await download(s.c))).text().then(s=>s.startsWith('%PDF-')),'assigned supervisor reads private PDF')
 assert((await download(x.c)).error,'foreign school still denied')
 assert((await rpc(t.c,row.id)).error,'cannot resubmit immutable evidence')
 await p.getByRole('button',{name:'ใส่ลิงก์ YouTube',exact:true}).click()
 await p.locator('#evidence-title').fill('Synthetic teaching clip')
 await p.locator('#evidence-url').fill('https://youtu.be/Synthetic12')
 await p.locator('#video-seconds').fill('120')
 await p.getByRole('button',{name:'บันทึกหลักฐานฉบับร่าง',exact:true}).click()
 const clip=p.locator('article.rounded-xl').filter({has:p.getByText('Synthetic teaching clip',{exact:true})})
 await clip.getByRole('checkbox').check()
 await clip.getByRole('button',{name:'ยืนยันส่งหลักฐานให้ผู้นิเทศ',exact:true}).click()
 await clip.getByText('ส่งหลักฐานให้ผู้นิเทศแล้ว',{exact:true}).waitFor()
 assert.equal(ok(await s.c.from('teaching_videos').select('status,external_url').eq('title','Synthetic teaching clip').single()).external_url,'https://www.youtube.com/watch?v=Synthetic12')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile layout fits')
 console.log('PASS teacher dashboard shortcut, private PDF submission and download permissions, and YouTube submission on phone-size viewport')
}finally{await browser.close();for(const u of [t,s,x,d])await u.c.auth.signOut()}
