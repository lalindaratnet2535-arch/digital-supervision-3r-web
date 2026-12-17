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
async function additionalWork(title,status){
 const cycle_id=ok(await root.from('supervision_cycles').insert({school_id:school,title,starts_on:'2026-12-01',ends_on:'2026-12-31',status}).select('id').single()).id
 return ok(await root.from('supervision_assignments').insert({cycle_id,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
}
const otherAssignment=await additionalWork('Synthetic alternative active cycle','active')
const plannedAssignment=await additionalWork('Synthetic planned cycle','planned')
const blank=ok(await t.c.from('lesson_plans').insert({assignment_id,title:'Synthetic missing-file draft'}).select('id').single()).id
const rpc=(client,p_plan_id)=>client.rpc('submit_lesson_plan_pdf',{p_plan_id})
assert((await rpc(t.c,blank)).error,'cannot submit without PDF')
assert((await rpc(s.c,blank)).error,'supervisor cannot submit for teacher')
assert((await rpc(x.c,blank)).error,'outside teacher cannot submit')
// A valid single-page PDF containing only synthetic text.
const previewBytes=(()=>{
 const content='BT /F1 24 Tf 24 96 Td (Synthetic lesson plan) Tj ET'
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 160] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
  '<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
 ]
 let body='%PDF-1.4\n'
 const offsets=objects.map((object,i)=>{const offset=body.length;body+=(i+1)+' 0 obj\n'+object+'\nendobj\n';return offset})
 const xref=body.length
 body+='xref\n0 '+(offsets.length+1)+'\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')
 return Buffer.from(body+'trailer\n<< /Size '+(offsets.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n')
})()
const browser=await chromium.launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const p=await ctx.newPage()
 await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
 await p.locator('#email').fill(t.email);await p.locator('#password').fill(t.password)
 await p.locator('.login-form button[type=submit],.login-form button:not([type])').first().click()
 async function pickUpload(page,type){
  const chooser=page.getByRole('region',{name:'เลือกรอบก่อนแนบหลักฐาน',exact:true})
  const go=chooser.getByRole('button',{name:type==='pdf'?'ไปที่ช่องแนบไฟล์ PDF':'ไปที่ช่องแนบลิงก์',exact:true})
  const picker=chooser.getByLabel('รอบที่เปิดรับหลักฐาน',{exact:true})
  await picker.waitFor()
  assert.equal(await picker.locator('option').count(),3,'only two open rounds and placeholder')
  assert.equal(await picker.locator('option[value="'+plannedAssignment+'"]').count(),0)
  assert.equal(await page.locator('#work-attach').count(),0,'no file form before choosing a round')
  assert.equal(await go.isEnabled(),false)
  await picker.selectOption(assignment_id)
  await go.click()
  await page.getByText(/ส่งหลักฐานเข้า:.*Synthetic submit PDF cycle/).waitFor()
 }
 await p.getByRole('button',{name:'แนบไฟล์ PDF',exact:true}).click({timeout:30000})
 await pickUpload(p,'pdf')
 await p.getByRole('heading',{name:'ไฟล์แผนและลิงก์ที่แนบในงานนี้',exact:true}).waitFor()
 await p.getByRole('region',{name:'ข้อมูลผู้รับการนิเทศ',exact:true}).getByText('Synthetic evidence teacher',{exact:true}).waitFor()
 const blankCard=p.locator('article.rounded-xl').filter({has:p.getByText('Synthetic missing-file draft',{exact:true})})
 await blankCard.getByText('ยังไม่มีไฟล์ PDF ที่เปิดได้',{exact:true}).waitFor()
 assert.equal(await blankCard.getByRole('button',{name:'เปิดดูแผน PDF',exact:true}).count(),0)
 await p.getByRole('button',{name:'ไปที่ช่องแนบแผน PDF',exact:true}).click()
 await p.waitForFunction(()=>document.activeElement?.id==='evidence-pdf')
 assert.equal(await blankCard.getByRole('button',{name:'ยืนยันส่ง PDF',exact:true}).isEnabled(),false)
 async function login(page,account){
  await page.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
  await page.locator('#email').fill(account.email);await page.locator('#password').fill(account.password)
  await page.locator('.login-form button[type=submit],.login-form button:not([type])').first().click()
 }
 const noWork=await (await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})).newPage()
 await login(noWork,x)
 await noWork.getByText('บัญชีนี้ยังไม่เห็นงานนิเทศ',{exact:false}).waitFor()
 await noWork.getByRole('button',{name:'แนบไฟล์ PDF',exact:true}).click()
 await noWork.getByText('ยังส่ง PDF แนบลิงก์ หรือพิมพ์ตอบไม่ได้',{exact:false}).waitFor()
 assert.equal(await noWork.locator('#evidence-pdf').count(),0)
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

 await p.locator('#evidence-title').fill('')
 await p.locator('#plan-notes').fill('Synthetic learning goals')
 await p.locator('#evidence-pdf').setInputFiles({name:'preview.pdf',mimeType:'application/octet-stream',buffer:previewBytes})
 await p.getByText('เลือกไฟล์แล้ว: preview.pdf · ยังไม่ได้บันทึก',{exact:true}).waitFor()
 // Native file pickers refocus the browser. The account is rechecked without
 // resetting the assignment, file selection, or notes while a response is pending.
 const roleUrl=/\/rest\/v1\/user_roles\?.*user_id=eq\./
 let releaseRoleCheck
 const roleGate=new Promise(resolve=>{releaseRoleCheck=resolve})
 const delayRole=async route=>{await roleGate;await route.continue()}
 await p.route(roleUrl,delayRole)
 const roleRequest=p.waitForRequest(roleUrl)
 await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await roleRequest
 try{
  assert.equal(await p.locator('#evidence-pdf').count(),1,'file input survives refocus during revalidation')
  assert.equal(await p.locator('#evidence-pdf').evaluate(el=>el.files?.[0]?.name),'preview.pdf')
  assert.equal(await p.locator('#plan-notes').inputValue(),'Synthetic learning goals')
 }finally{releaseRoleCheck();await p.unroute(roleUrl,delayRole)}
 const attach=p.locator('#work-attach')
 const saveDraft=attach.getByRole('button',{name:'บันทึกแผน PDF',exact:true})
 assert.equal(await saveDraft.isEnabled(),true,'saving privately is not sharing')
 await saveDraft.click()
 await p.getByText('บันทึกไฟล์เป็นฉบับร่างแล้ว',{exact:true}).waitFor()
 const row=ok(await t.c.from('lesson_plans').select('id,object_path,notes').eq('title','แผนการจัดการเรียนรู้').single())
 assert.equal(row.notes,'Synthetic learning goals')
 assert.equal(ok(await t.c.from('lesson_plans').select('id').eq('assignment_id',otherAssignment)).length,0)
 assert.equal(ok(await t.c.from('lesson_plans').select('id').eq('assignment_id',plannedAssignment)).length,0)
 const download=c=>c.storage.from('lesson-plans').download(row.object_path)
 const card=p.locator('article.rounded-xl').filter({has:p.getByText('แผนการจัดการเรียนรู้',{exact:true})})
 await card.getByText('แนบไฟล์ PDF แล้ว',{exact:true}).waitFor()
 await card.getByRole('button',{name:'ดาวน์โหลดแผน PDF',exact:true}).waitFor()
 assert.equal(await card.evaluate(el=>el===el.ownerDocument.activeElement),true,'newly uploaded evidence receives focus')
 async function openPreview(container,page){
  await container.getByRole('button',{name:'เปิดดูแผน PDF',exact:true}).click()
  const frame=container.locator('iframe[title="อ่านแผน PDF: แผนการจัดการเรียนรู้"]')
  await frame.waitFor()
  const src=await frame.getAttribute('src')
  assert.match(src,/^blob:/)
  assert.equal(await page.evaluate(async src=>await (await fetch(src)).text(),src),previewBytes.toString())
  assert.equal(await container.getByRole('link',{name:'เปิด PDF ในแท็บใหม่',exact:true}).getAttribute('href'),src)
  await container.getByRole('button',{name:'ปิดตัวอ่าน PDF',exact:true}).click()
  assert.equal(await frame.count(),0)
  assert.equal(await page.evaluate(async src=>fetch(src).then(()=>false,()=>true),src),true,'closing revokes private blob URL')
 }
 await openPreview(card,p)
 assert.equal(ok(await t.c.from('lesson_plans').select('status').eq('id',row.id).single()).status,'draft')
 assert.equal(ok(await s.c.from('lesson_plans').select('id').eq('id',row.id)).length,0,'reviewer cannot see the saved draft')
 assert((await download(s.c)).error,'reviewer cannot download the private draft')
 await p.reload()
 const homeDrafts=p.getByRole('region',{name:'แผน PDF ฉบับร่างของฉัน',exact:true})
 const savedCard=homeDrafts.locator('article').filter({has:p.getByText('แผนการจัดการเรียนรู้',{exact:true})})
 await savedCard.getByText('แนบไฟล์ PDF แล้ว',{exact:true}).waitFor()
 await openPreview(savedCard,p)
 await p.getByRole('button',{name:'แนบไฟล์ PDF',exact:true}).click()
 await pickUpload(p,'pdf')
 await card.getByText('บันทึกแผน PDF แล้ว เปิดดูได้เลย (ยังไม่ได้ส่งให้ผู้นิเทศ)',{exact:true}).waitFor()
 const submitPdf=card.getByRole('button',{name:'ยืนยันส่ง PDF',exact:true})
 assert.equal(await submitPdf.isEnabled(),false,'actual sharing still needs consent')
 await card.getByRole('checkbox').check()
 await submitPdf.click()
 await card.getByText('ส่งหลักฐานให้ผู้นิเทศแล้ว',{exact:true}).waitFor()
 assert.equal(ok(await s.c.from('lesson_plans').select('id').eq('id',blank)).length,0,'reviewer cannot see an unrelated draft')
 assert.equal(ok(await s.c.from('lesson_plans').select('status').eq('id',row.id).single()).status,'submitted')
 assert(await (ok(await download(s.c))).text().then(s=>s.startsWith('%PDF-')),'assigned supervisor reads private PDF')
 assert((await download(x.c)).error,'foreign school still denied')
 assert((await rpc(t.c,row.id)).error,'cannot resubmit immutable evidence')
 await p.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'หน้าหลัก',exact:true}).click()
 const homeEvidence=page=>page.getByRole('region',{name:'แผนและคลิปที่ส่งแล้ว',exact:true})
 await homeEvidence(p).getByText('แผนการจัดการเรียนรู้',{exact:true}).waitFor()
 await p.getByRole('button',{name:'แนบลิงก์ YouTube',exact:true}).click()
 await pickUpload(p,'video')
 await p.locator('#evidence-url').waitFor()
 await p.locator('#evidence-title').fill('Synthetic teaching clip')
 await p.locator('#evidence-url').fill('https://youtu.be/Synthetic12')
 await p.locator('#video-seconds').fill('120')
 const videoSend=attach.getByRole('button',{name:'แนบและส่งลิงก์',exact:true})
 assert.equal(await videoSend.isEnabled(),false)
 await attach.getByRole('checkbox').check()
 await videoSend.click()
 await p.getByText('ส่งหลักฐานให้ผู้นิเทศแล้ว',{exact:true}).waitFor()
 const clip=p.locator('article.rounded-xl').filter({has:p.getByText('Synthetic teaching clip',{exact:true})})
 await clip.getByRole('link',{name:'เปิดวิดีโอใน YouTube',exact:true}).waitFor()
 await clip.getByText('https://www.youtube.com/watch?v=Synthetic12',{exact:true}).waitFor()
 assert.equal(ok(await s.c.from('teaching_videos').select('status,external_url').eq('title','Synthetic teaching clip').single()).external_url,'https://www.youtube.com/watch?v=Synthetic12')
 const review=await (await browser.newContext({viewport:{width:1280,height:900}})).newPage()
 await login(review,s)
 await homeEvidence(review).getByRole('button',{name:'ดาวน์โหลดแผน PDF',exact:true}).waitFor()
 await homeEvidence(review).getByRole('link',{name:'เปิดวิดีโอใน YouTube',exact:true}).waitFor()
 await review.reload()
 await homeEvidence(review).getByText('Synthetic teaching clip',{exact:true}).waitFor()
 await noWork.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'หน้าหลัก',exact:true}).click()
 await homeEvidence(noWork).getByText('ยังไม่มีแผนหรือคลิปที่ส่งแล้วในงานของคุณ',{exact:true}).waitFor()
 const unrelatedDirector=await browser.newPage()
 await login(unrelatedDirector,d)
 await homeEvidence(unrelatedDirector).getByText('ยังไม่มีแผนหรือคลิปที่ส่งแล้วในงานของคุณ',{exact:true}).waitFor()
 await unrelatedDirector.close()

 await review.getByRole('navigation',{name:'เมนูหลัก',exact:true}).getByRole('button',{name:'งานนิเทศ',exact:true}).click()
 await review.getByRole('button',{name:/Synthetic submit PDF cycle/}).click()
 await review.getByRole('button',{name:'เปิดหลักฐานของครู',exact:true}).click()
 const pdfReview=review.locator('article.rounded-xl').filter({has:review.getByText('แผนการจัดการเรียนรู้',{exact:true})})
 await pdfReview.getByText('แนบไฟล์ PDF แล้ว',{exact:true}).waitFor()
 await openPreview(pdfReview,review)
 assert.equal(await review.getByText('Synthetic missing-file draft',{exact:true}).count(),0)
 const downloaded=review.waitForEvent('download')
 await pdfReview.getByRole('button',{name:'ดาวน์โหลดแผน PDF',exact:true}).click()
 assert.match((await downloaded).suggestedFilename(),/\.pdf$/)
 assert.equal(await review.getByRole('link',{name:'เปิดวิดีโอใน YouTube',exact:true}).getAttribute('href'),'https://www.youtube.com/watch?v=Synthetic12')
 await review.getByText('https://www.youtube.com/watch?v=Synthetic12',{exact:true}).waitFor()
 // Start on the reviewer dashboard, just like the affected user.
 await review.getByRole('navigation',{name:'เมนูหลัก',exact:true}).getByRole('button',{name:'หน้าหลัก',exact:true}).click()
 const clipCard=homeEvidence(review).locator('div.grid.gap-2').filter({has:review.getByText('Synthetic teaching clip',{exact:true})})
 await clipCard.getByRole('button',{name:'เขียนข้อเสนอแนะจากหลักฐานนี้',exact:true}).click()
 const supervisorChat=review.locator('#work-messages')
 await supervisorChat.getByText('ช่องส่งข้อเสนอแนะของผู้นิเทศ',{exact:true}).waitFor()
 assert.equal(await supervisorChat.getByRole('button',{name:'ส่งข้อเสนอแนะถึงครู',exact:true}).isEnabled(),false)
 await supervisorChat.getByLabel('สะท้อนผลการสอน',{exact:true}).fill('Synthetic supervisor evidence comment')
 await supervisorChat.getByLabel('ข้อเสนอแนะเพื่อพัฒนา',{exact:true}).fill('Synthetic next step for teaching')
 await supervisorChat.getByRole('button',{name:'ส่งข้อเสนอแนะถึงครู',exact:true}).click()
 await supervisorChat.getByText('ส่งข้อเสนอแนะให้ผู้รับการนิเทศแล้ว',{exact:true}).waitFor()
 await supervisorChat.getByText('Synthetic supervisor evidence comment',{exact:false}).waitFor()
 await p.getByRole('navigation',{name:'เมนูมือถือ',exact:true}).getByRole('button',{name:'หน้าหลัก',exact:true}).click()
 const teacherHome=p.getByRole('region',{name:'ข้อเสนอแนะจากผู้นิเทศ',exact:true})
 await teacherHome.getByText('Synthetic next step for teaching',{exact:false}).waitFor()
 await teacherHome.getByRole('button',{name:'อ่านและตอบกลับในงานนี้',exact:true}).click()
 const teacherChat=p.locator('#work-messages')
 await teacherChat.getByText('Synthetic supervisor evidence comment',{exact:false}).waitFor()
 await teacherChat.getByText('ช่องตอบกลับของผู้รับการนิเทศ',{exact:true}).waitFor()
 await teacherChat.getByLabel('ข้อความ',{exact:true}).fill('Synthetic teacher reply')
 await teacherChat.getByRole('button',{name:'ส่งข้อความ',exact:true}).click()
 await teacherChat.getByText('Synthetic teacher reply',{exact:true}).waitFor()
 await supervisorChat.getByRole('button',{name:'รีเฟรช',exact:true}).click()
 await supervisorChat.getByText('Synthetic teacher reply',{exact:true}).waitFor()
 assert.equal(ok(await x.c.from('messages').select('id').eq('assignment_id',assignment_id)).length,0)
 assert.equal(ok(await d.c.from('messages').select('id').eq('assignment_id',assignment_id)).length,0,'unassigned director cannot read feedback')
 assert((await d.c.from('messages').insert({assignment_id,body:'Synthetic denied'})).error,'unassigned director cannot post feedback')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile layout fits')
 // Losing access on refocus still removes the open private dashboard.
 ok(await root.from('user_roles').update({active:false}).eq('user_id',t.id))
 await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await p.getByRole('heading',{name:'ไม่สามารถเข้าใช้งาน',exact:true}).waitFor()
 assert.equal(await teacherChat.count(),0,'revoked teacher loses open work after revalidation')
 console.log('PASS teacher dashboard shortcut, private PDF submission and download permissions, and YouTube submission on phone-size viewport')
}finally{await browser.close();for(const u of [t,s,x,d])await u.c.auth.signOut()}
