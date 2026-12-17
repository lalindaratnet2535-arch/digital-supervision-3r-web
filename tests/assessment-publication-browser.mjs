import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'

const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated local only')
const root=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{assert(!r.error,'synthetic fixture failed');return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic browser assessment '+randomUUID()}).select('id').single()).id
async function fixture(role){
 const email=randomUUID()+'@example.test',password=randomBytes(18).toString('hex')+'Aa1!'
 const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id
 ok(await root.from('profiles').insert({id,display_name:'Synthetic publication '+role}))
 ok(await root.from('user_roles').insert({user_id:id,school_id:school,role,supervisor_position:(role==='supervisor')?'academic_head':null}))
 return {id,email,password}
}
const t=await fixture('teacher'),s=await fixture('supervisor'),d=await fixture('director')
const title='Synthetic publication cycle'
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title,starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
ok(await root.from('lesson_plans').insert({assignment_id:assignment,title:'Synthetic PDF',status:'submitted',external_url:'https://drive.google.com/file/d/Synthetic123/view',external_share_confirmed:true}))
ok(await root.from('teaching_videos').insert({assignment_id:assignment,title:'Synthetic lesson clip',duration_seconds:100,status:'submitted',external_url:'https://www.youtube.com/watch?v=Synthetic12',external_share_confirmed:true}))
ok(await root.from('reflections').insert({assignment_id:assignment,body:'Synthetic teacher reflection',status:'submitted'}))
ok(await root.from('reflections').insert({assignment_id:assignment,body:'Synthetic additional submitted reflection',status:'submitted'}))
const rubric_version='SYNTHETIC-BROWSER-'+randomUUID(),feedback='Synthetic approved assessment feedback'
const criterion=ok(await root.from('assessment_criteria').insert({rubric_version,code:'T01',label:'Synthetic criterion only',description:'5: Synthetic level five\n4: Synthetic level four\n3: Synthetic level three\n2: Synthetic level two\n1: Synthetic level one'}).select('id').single()).id
ok(await root.from('approved_assessment_rubrics').insert({rubric_version,school_id:school}))
const draft=ok(await root.from('assessments').insert({assignment_id:assignment,assessor_id:s.id,rubric_version,feedback}).select('id').single()).id
ok(await root.from('assessment_scores').insert({assessment_id:draft,criterion_id:criterion,rubric_version,score:4}))
const browser=await chromium.launch({headless:true})
try{
 async function open(account,viewport){
  const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true})
  const p=await ctx.newPage()
  await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
  await p.locator('#email').fill(account.email);await p.locator('#password').fill(account.password)
  await p.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
  await p.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'งานนิเทศ',exact:true}).click({timeout:30000})
  await p.getByRole('button',{name:new RegExp(title)}).click()
  await p.getByRole('heading',{name:'การประเมินการจัดการเรียนรู้',exact:true}).waitFor()
  return p
 }
 const teacher=await open(t,{width:390,height:844})
 await teacher.getByText('ยังไม่มีผลประเมินที่เผยแพร่และเข้าถึงได้',{exact:true}).waitFor()
 assert.equal(await teacher.getByText(feedback,{exact:true}).count(),0)
 const supervisor=await open(s,{width:1024,height:768})
 const director=await open(d,{width:390,height:844})
 for (const title of ['ครูส่งแผนการสอนแล้ว','ครูส่งคลิปการสอนแล้ว','ครูส่งบันทึกสะท้อนคิดแล้ว']) {
  await supervisor.getByText(title,{exact:true}).waitFor()
  assert.equal(await supervisor.getByText(title,{exact:true}).count(),1,'at most one alert per handoff kind')
  assert.equal(await director.getByText(title,{exact:true}).count(),0)
  assert.equal(await teacher.getByText(title,{exact:true}).count(),0)
 }
 assert.equal(await teacher.getByText('ผู้นิเทศเผยแพร่ผลประเมินแล้ว',{exact:true}).count(),0)
 const closeButton=director.getByRole('button',{name:'ปิดรอบนิเทศ',exact:true})
 assert.equal(await closeButton.isEnabled(),false)
 await supervisor.getByText('คำอธิบายคะแนน 1–5',{exact:true}).click()
 await supervisor.locator('details li').filter({hasText:'Synthetic level five'}).waitFor()
 await supervisor.getByText('คะแนนรวม: 4 / 5',{exact:true}).waitFor()
 const completion=supervisor.getByRole('button',{name:'ยืนยันนิเทศเสร็จ',exact:true})
 const handoff=supervisor.getByRole('checkbox',{name:/ให้ครูมีโอกาสอ่านผลและตอบกลับแล้ว/})
 assert.equal(await completion.isEnabled(),false,'draft result does not enable completion')
 assert.equal(await handoff.isEnabled(),false,'draft result does not enable handoff')
 const activate=supervisor.getByRole('button',{name:'เผยแพร่ผลประเมิน',exact:true})
 await activate.waitFor()
 assert.equal(await activate.isEnabled(),false)
 await supervisor.getByRole('checkbox',{name:/ยืนยันให้ครูผู้รับการนิเทศ/}).check()
 const scoreField=supervisor.getByLabel('คะแนน (1–5)',{exact:true})
 await scoreField.selectOption('5')
 assert.equal(await activate.isEnabled(),false,'uncommitted grade blocks publication')
 await scoreField.selectOption('4')
 await supervisor.getByRole('checkbox',{name:/ยืนยันให้ครูผู้รับการนิเทศ/}).check()
 await activate.click()
 await supervisor.getByText('เผยแพร่ผลประเมินแล้ว',{exact:true}).waitFor()
 assert.equal(await supervisor.locator('#overall-feedback').count(),0)
 await teacher.getByRole('heading',{name:'การประเมินการจัดการเรียนรู้',exact:true}).locator('..').getByRole('button',{name:'รีเฟรช',exact:true}).click()
 await teacher.getByText(feedback,{exact:true}).waitFor()
 await teacher.getByText('ผู้นิเทศเผยแพร่ผลประเมินแล้ว',{exact:true}).waitFor({timeout:20000})
 assert.equal(await supervisor.getByText('ผู้นิเทศเผยแพร่ผลประเมินแล้ว',{exact:true}).count(),0)
 assert.equal(await director.getByText('ผู้นิเทศเผยแพร่ผลประเมินแล้ว',{exact:true}).count(),0)
 await teacher.getByText('คะแนน: 4 / 5',{exact:true}).waitFor()
 await teacher.getByText('คะแนนรวม: 4 / 5',{exact:true}).waitFor()
 await supervisor.getByLabel('เวลาของคลิป (วินาที)',{exact:true}).fill('20')
 await supervisor.getByLabel('ข้อเสนอแนะ / การสะท้อนคิด',{exact:true}).fill('Synthetic timed feedback')
 await supervisor.getByRole('button',{name:'บันทึกข้อเสนอแนะ',exact:true}).first().click()
 await supervisor.getByText('Synthetic timed feedback',{exact:true}).waitFor()
 // Two-way reply and follow-up remain available until individual completion.
 await teacher.getByLabel('ข้อความ',{exact:true}).fill('Synthetic reply after publication')
 await teacher.getByRole('button',{name:'ส่งข้อความ',exact:true}).click()
 await teacher.getByText('Synthetic reply after publication',{exact:true}).waitFor()
 await supervisor.getByText('Synthetic reply after publication',{exact:true}).waitFor({timeout:20000})
 await supervisor.getByLabel('เป้าหมาย / สิ่งที่ต้องพัฒนา',{exact:true}).fill('Synthetic next learning goal')
 await supervisor.getByLabel('วันที่ติดตามผล',{exact:true}).fill('2027-01-05')
 await supervisor.getByRole('button',{name:'เพิ่มเป้าหมายการพัฒนา',exact:true}).click()
 await supervisor.getByText('Synthetic next learning goal',{exact:true}).waitFor()
 assert.equal(await completion.isEnabled(),false,'handoff acknowledgement is explicit')
 await handoff.check()
 supervisor.once('dialog',dialog=>dialog.accept())
 await completion.click()
 await supervisor.getByText('ยืนยันนิเทศเสร็จแล้ว',{exact:true}).waitFor()
 await supervisor.getByText('นิเทศเสร็จแล้ว อ่านผลย้อนหลังได้',{exact:true}).waitFor()
 assert.equal(await supervisor.getByRole('button',{name:'ส่งข้อเสนอแนะถึงครู',exact:true}).count(),0)
 assert.equal(await supervisor.getByRole('button',{name:'เพิ่มเป้าหมายการพัฒนา',exact:true}).count(),0)
 assert.equal(await supervisor.getByLabel('เวลาของคลิป (วินาที)',{exact:true}).count(),0)
 await supervisor.getByText('Synthetic timed feedback',{exact:true}).waitFor()
 await supervisor.getByText(feedback,{exact:true}).waitFor()
 assert.equal(ok(await root.from('development_plans').select('status').eq('assignment_id',assignment).single()).status,'planned')
 await director.getByRole('button',{name:'อัปเดตสถานะรอบ',exact:true}).click()
 await director.getByText('นิเทศเสร็จ 1 จาก 1 คน',{exact:true}).waitFor()
 director.once('dialog',dialog=>dialog.accept())
 await closeButton.click()
 await director.getByText('ปิดรอบนิเทศแล้ว',{exact:true}).waitFor()
 assert.equal(ok(await root.from('supervision_cycles').select('status').eq('id',cycle).single()).status,'closed')
 for(const page of [teacher,supervisor,director])assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow')
 console.log('PASS teacher mobile does not see drafts, supervisor tablet publishes explicitly, and teacher mobile receives the published result')
}finally{await browser.close()}
