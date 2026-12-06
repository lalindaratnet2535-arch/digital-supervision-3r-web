import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {randomBytes,randomUUID} from 'node:crypto'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'

const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
const app='http://127.0.0.1:4173/digital-supervision-3r-web/'
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'capture only on isolated local Supabase')
const root=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{assert(!r.error,'illustrative fixture failed: '+(r.error?.code??''));return r.data}
const school=ok(await root.from('schools').insert({name:'โรงเรียนตัวอย่าง (ข้อมูลจำลอง)'}).select('id').single()).id
async function fixture(role,name){
 const email=randomUUID()+'@example.test',password=randomBytes(27).toString('hex')+'Aa1!'
 const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id
 ok(await root.from('profiles').insert({id,display_name:name}))
 ok(await root.from('user_roles').insert({user_id:id,school_id:school,role,supervisor_position:role==='supervisor'?'academic_head':null}))
 return {id,email,password}
}
const director=await fixture('director','ผู้อำนวยการตัวอย่าง'),teacher=await fixture('teacher','ครูตัวอย่าง'),head=await fixture('supervisor','หัวหน้างานวิชาการตัวอย่าง')
const title='รอบนิเทศตัวอย่าง เดือนธันวาคม'
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title,starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
ok(await root.from('supervision_cycles').insert({school_id:school,title:'รอบถัดไป (ตัวอย่าง)',starts_on:'2027-01-04',ends_on:'2027-01-29'}))
const assignment_id=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:teacher.id,supervisor_id:head.id}).select('id').single()).id
ok(await root.from('lesson_plans').insert({assignment_id,title:'แผนการสอนตัวอย่าง: คำถามในชีวิตประจำวัน',status:'submitted',external_url:'https://drive.google.com/file/d/Synthetic123/view',external_share_confirmed:true}))
ok(await root.from('teaching_videos').insert({assignment_id,title:'คลิปการจัดกิจกรรมตัวอย่าง',duration_seconds:120,status:'submitted',external_url:'https://www.youtube.com/watch?v=Synthetic12',external_share_confirmed:true}))
ok(await root.from('reflections').insert({assignment_id,body:'ตัวอย่าง: ผู้เรียนกล้าตอบมากขึ้น คาบถัดไปจะเพิ่มเวลาคิดก่อนตอบ',status:'submitted'}))
const rubric_version='เกณฑ์ตัวอย่างสำหรับภาพสาธิต'
const labels=['เป้าหมายและกิจกรรมสอดคล้องกัน','ผู้เรียนมีส่วนร่วม','ตรวจความเข้าใจและสะท้อนผล']
const criteria=ok(await root.from('assessment_criteria').insert(labels.map((label,i)=>({rubric_version,code:'DEMO-0'+(i+1),label}))).select('id'))
ok(await root.from('approved_assessment_rubrics').insert({rubric_version,school_id:school}))
const assessment_id=ok(await root.from('assessments').insert({assignment_id,assessor_id:head.id,rubric_version,status:'published',feedback:'ข้อมูลตัวอย่าง: ใช้คำถามต่อยอดได้ชัดเจน ลองเก็บตัวอย่างคำตอบของผู้เรียนก่อนสรุปบทเรียน'}).select('id').single()).id
ok(await root.from('assessment_scores').insert(criteria.map((row,i)=>({assessment_id,criterion_id:row.id,rubric_version,score:i===2?3:4,comment:'ข้อเสนอแนะจำลองเพื่อประกอบภาพหน้าจอ'}))))
await mkdir('screenshots',{recursive:true})
const browser=await chromium.launch({headless:true})
try{
 for(const [kind,width,height,mobile] of [['desktop',1440,1000,false],['mobile',390,844,true]]){
  const opts={viewport:{width,height},deviceScaleFactor:2,isMobile:mobile,hasTouch:mobile,locale:'th-TH',timezoneId:'Asia/Bangkok'}
  const d=await browser.newContext(opts),t=await browser.newContext(opts)
  try{
   for(const c of [d,t])await c.route(/^https:\/\/(?:drive\.google\.com|(?:www\.)?youtube\.com)\//,route=>route.abort())
   const p=await d.newPage(),q=await t.newPage()
   async function shot(page,num,name,scrollSelector){
    if(scrollSelector){
     await page.locator(scrollSelector).first().evaluate(el=>{const top=window.scrollY+el.getBoundingClientRect().top;window.scrollTo(0,Math.max(0,top-18))})
    }
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'rendered width fits')
    await page.screenshot({path:'screenshots/'+kind+'-'+num+'-'+name+'.png',animations:'disabled',caret:'hide'})
   }
   async function login(page,account){
    await page.goto(app,{waitUntil:'domcontentloaded'})
    await page.locator('#email').fill(account.email)
    await page.locator('#password').fill(account.password)
    await page.locator('.login-form button[type=submit],.login-form button:not([type])').first().click()
    await page.getByRole('navigation',{name:mobile?'เมนูมือถือ':'เมนูหลัก',exact:true}).waitFor({timeout:30000})
   }
   const work=page=>page.getByRole('navigation',{name:mobile?'เมนูมือถือ':'เมนูหลัก',exact:true}).getByRole('button',{name:'งานนิเทศ',exact:true}).click()
   await p.goto(app,{waitUntil:'domcontentloaded'})
   await p.locator('#password').waitFor()
   await p.locator('button.password-toggle svg').waitFor()
   if(mobile)await p.locator('#guest-login').scrollIntoViewIfNeeded()
   await shot(p,'01','login')
   await login(p,director)
   await p.getByRole('heading',{name:'แดชบอร์ดผู้บริหารสถานศึกษา',exact:true}).waitFor()
   await p.getByText('ผู้อำนวยการตัวอย่าง',{exact:true}).waitFor()
   await shot(p,'02','director-dashboard')
   await work(p)
   await p.locator('#assign-cycle').selectOption({label:'รอบถัดไป (ตัวอย่าง)'})
   await p.getByRole('checkbox',{name:'ครูตัวอย่าง',exact:true}).check()
   await shot(p,'03','assign-teachers',mobile?'form:has(#assign-cycle)':undefined)
   await login(q,teacher)
   await work(q)
   await q.getByRole('button',{name:new RegExp(title)}).click()
   await q.getByRole('heading',{name:'หลักฐานการนิเทศผ่านลิงก์',exact:true}).waitFor()
   await q.getByText('คลิปการจัดกิจกรรมตัวอย่าง',{exact:true}).waitFor()
   await shot(q,'04','teacher-evidence','section:has(>h3:text-is("หลักฐานการนิเทศผ่านลิงก์"))')
   await q.getByText('คะแนนรวม: 11 / 15',{exact:true}).waitFor()
   await shot(q,'05','teacher-published-results','section:has(>div>h3:text-is("การประเมินการจัดการเรียนรู้"))')
  }finally{await d.close();await t.close()}
 }
}finally{await browser.close()}
