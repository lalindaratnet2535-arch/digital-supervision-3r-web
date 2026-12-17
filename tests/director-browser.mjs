import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'Local stack only')
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{if(r.error)throw Error('Local UI fixture failed');return r.data}
const school=ok(await admin.from('schools').insert({name:'Synthetic director UI school'}).select('id').single()).id
async function fixture(role,suffix='',position='academic_head'){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!';const u=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user;ok(await admin.from('profiles').insert({id:u.id,display_name:'Synthetic UI '+role+suffix}));ok(await admin.from('user_roles').insert({user_id:u.id,role,school_id:school,supervisor_position:role==='supervisor'?position:null}));return {email,password,id:u.id}}
const d=await fixture('director'),t=await fixture('teacher'),s=await fixture('supervisor'),t2=await fixture('teacher',' Beta'),subject=await fixture('supervisor',' Subject','subject_head'),unplaced=await fixture('supervisor',' Unplaced',null)
const inactive=await fixture('teacher',' Inactive')
ok(await admin.from('user_roles').update({active:false}).eq('user_id',inactive.id))
const outsideSchool=ok(await admin.from('schools').insert({name:'Synthetic other director UI school'}).select('id').single()).id
const outside=await fixture('teacher',' Outside')
ok(await admin.from('user_roles').update({school_id:outsideSchool}).eq('user_id',outside.id))
const browser=await chromium.launch({headless:true})
try{
 for(const [width,height,touch] of [[390,844,true],[1024,768,true],[1440,900,false]]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
  try{
   const p=await ctx.newPage()
   await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/',{waitUntil:'domcontentloaded'})
   await p.locator('#email').fill(d.email);await p.locator('#password').fill(d.password)
   await p.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
   await p.getByRole('heading',{name:'แดชบอร์ดผู้บริหารสถานศึกษา'}).waitFor({timeout:30000})
   await p.getByRole('navigation',{name:touch?'เมนูมือถือ':'เมนูหลัก',exact:true}).getByRole('button',{name:'งานนิเทศ'}).click()
   const title='Synthetic UI cycle '+width
   await p.locator('#cycle-title').fill(title)
   await p.locator('#cycle-start').fill('2026-12-01')
   await p.locator('#cycle-end').fill('2026-12-31')
   await p.getByRole('button',{name:'สร้างรอบนิเทศ',exact:true}).click()
   await p.getByText('สร้างรอบนิเทศแล้ว',{exact:true}).waitFor()
   const cycle=ok(await admin.from('supervision_cycles').select('id,status').eq('school_id',school).eq('title',title).single())
   assert.equal(cycle.status,'planned')
   await p.locator('#assign-cycle').selectOption(cycle.id)
   const roster=p.getByRole('list',{name:'รายชื่อครูในโรงเรียน'})
   const inactiveRow=roster.getByRole('listitem').filter({hasText:'Synthetic UI teacher Inactive'})
   await inactiveRow.getByText(/ปิดสิทธิ์เข้าใช้งาน/).waitFor()
   assert.equal(await inactiveRow.getByRole('checkbox').count(),0)
   assert.equal(await roster.getByText('Synthetic UI teacher Outside').count(),0)
   await p.locator('#teacher-search').fill('Inactive')
   await inactiveRow.waitFor()
   assert.equal(await p.getByRole('button',{name:'เลือกครูทั้งหมดที่มอบหมายได้'}).isEnabled(),false)
   await p.locator('#teacher-search').fill('Beta')
   await p.getByRole('checkbox',{name:'Synthetic UI teacher Beta',exact:true}).check()
   await p.locator('#teacher-search').fill('')
   await p.getByRole('checkbox',{name:'Synthetic UI teacher',exact:true}).check()
   await p.getByText('เลือกแล้ว 2 คน',{exact:true}).waitFor()
   assert.equal(await p.locator('#assign-supervisor').inputValue(),d.id,'director selected by default')
   const selfAssigned=width===390
   const selector=p.locator('#assign-supervisor')
   assert.match(await selector.locator('option[value="'+s.id+'"]').innerText(),/หัวหน้างานวิชาการ/)
   assert.match(await selector.locator('option[value="'+subject.id+'"]').innerText(),/หัวหน้ากลุ่มสาระการเรียนรู้/)
   assert.equal(await selector.locator('option[value="'+unplaced.id+'"]').count(),0)
   const delegated=width===1024?subject.id:s.id
   if(!selfAssigned)await selector.selectOption(delegated)
   await p.getByRole('button',{name:'บันทึกการมอบหมาย',exact:true}).click()
   await p.getByText('มอบหมายงานแล้ว 2 คน',{exact:true}).waitFor()
   await p.getByText(/ไม่มีครูที่ยังไม่ได้รับมอบหมายในรอบนี้/).waitFor()
   assert.equal(await roster.getByText('มอบหมายแล้วในรอบนี้',{exact:true}).count(),2)
   assert.equal(await roster.getByRole('checkbox').count(),0)
   assert.equal(await p.getByRole('button',{name:'บันทึกการมอบหมาย',exact:true}).isEnabled(),false)
   const row=ok(await admin.from('supervision_assignments').select('teacher_id,supervisor_id').eq('cycle_id',cycle.id))
   assert.deepEqual(row.map(x=>x.teacher_id).sort(),[t.id,t2.id].sort());assert(row.every(x=>x.supervisor_id===(selfAssigned?d.id:delegated)))
   const card=p.locator('article').filter({has:p.getByText(title,{exact:true})})
   await card.getByRole('button',{name:'เปิดรอบนิเทศ',exact:true}).click()
   await p.getByText('เปิดรอบนิเทศแล้ว',{exact:true}).waitFor()
   assert.equal(ok(await admin.from('supervision_cycles').select('status').eq('id',cycle.id).single()).status,'active')
   await p.getByText(/รอบนี้เปิดแล้ว ดูรายชื่อได้/).waitFor()
   assert.equal(await p.locator('#assign-cycle').inputValue(),cycle.id)
   assert.equal(await roster.getByText('มอบหมายแล้วในรอบนี้',{exact:true}).count(),2)
   assert.equal(await p.getByRole('button',{name:'บันทึกการมอบหมาย',exact:true}).isEnabled(),false)
   if(selfAssigned){
    await p.getByRole('button',{name:new RegExp(title)}).first().click()
    await p.getByText('เปิดรอบการนิเทศที่คุณได้รับมอบหมายแล้ว',{exact:true}).waitFor()
    const teacher=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    try{
     const tp=await teacher.newPage()
     await tp.goto(p.url(),{waitUntil:'domcontentloaded'})
     await tp.locator('#email').fill(t.email);await tp.locator('#password').fill(t.password)
     await tp.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
     await tp.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'งานนิเทศ'}).click()
     await tp.getByRole('button',{name:new RegExp(title)}).click()
     const notification=tp.locator('article').filter({has:tp.getByText('เปิดรอบการนิเทศที่คุณได้รับมอบหมายแล้ว',{exact:true})}).filter({has:tp.getByRole('button',{name:'ทำเครื่องหมายว่าอ่านแล้ว',exact:true})}).last()
     await notification.getByRole('button',{name:'ทำเครื่องหมายว่าอ่านแล้ว',exact:true}).click()
     await tp.getByText('แจ้งเตือนของฉัน (0 ยังไม่อ่านใน 50 รายการล่าสุด)',{exact:true}).waitFor()
     // A director can write as the assigned reviewer, without opening an assessment.
     await p.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'หน้าหลัก'}).click()
     await p.getByRole('button',{name:'เลือกงานเพื่อเขียนข้อเสนอแนะ',exact:true}).click()
     const work=p.locator('.work-card').filter({has:p.getByText('ครูผู้รับการนิเทศ: Synthetic UI teacher',{exact:true})})
     await work.click()
     const grouped=p.locator('#work-messages')
     await grouped.getByLabel('ข้อเสนอแนะเพื่อพัฒนา',{exact:true}).fill('Synthetic director assignment feedback')
     await grouped.getByRole('button',{name:'ส่งข้อเสนอแนะถึงครู',exact:true}).click()
     await grouped.getByText('ส่งข้อเสนอแนะให้ผู้รับการนิเทศแล้ว',{exact:true}).waitFor()
     await tp.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'หน้าหลัก'}).click()
     await tp.getByRole('region',{name:'ข้อเสนอแนะจากผู้นิเทศ',exact:true}).getByText(/Synthetic director assignment feedback/).waitFor()
     console.log('PASS assigned director and teacher see activation alert; teacher marks it read on mobile')
    }finally{await teacher.close()}
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
   await p.getByRole('navigation',{name:touch?'เมนูมือถือ':'เมนูหลัก',exact:true}).getByRole('button',{name:'ปฏิทิน',exact:true}).click()
   await p.getByRole('heading',{name:'กำหนดการนิเทศรายเดือน'}).waitFor()
   await p.locator('input[type=month]').fill('2026-12')
   await p.getByRole('heading',{name:title,exact:true}).waitFor()
   await p.locator('input[type=month]').fill('2027-01')
   await p.getByText('ไม่พบรอบการนิเทศที่คุณมีสิทธิ์ดูในเดือนนี้',{exact:true}).waitFor()
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Calendar horizontal overflow')
   console.log('PASS director planning and calendar browser '+width+'x'+height)
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
