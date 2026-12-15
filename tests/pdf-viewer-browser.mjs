import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'isolated stack only')
const root=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{if(r.error)throw Error('fixture failed: '+(r.error.code||'unknown'));return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic PDF UI school'}).select('id').single()).id
async function fixture(role){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic '+role}));ok(await root.from('user_roles').insert({user_id:id,school_id:school,role,supervisor_position:(role==='supervisor')?'academic_head':null}));return {id,email,password}}
const t=await fixture('teacher'),s=await fixture('supervisor')
const cycle=ok(await root.from('supervision_cycles').insert({school_id:school,title:'Synthetic PDF UI cycle',starts_on:'2026-12-01',ends_on:'2026-12-31',status:'active'}).select('id').single()).id
const assignment=ok(await root.from('supervision_assignments').insert({cycle_id:cycle,teacher_id:t.id,supervisor_id:s.id}).select('id').single()).id
const browser=await chromium.launch({headless:true})
try{for(const [width,height,touch] of [[390,844,true],[1024,768,true],[1440,900,false]]){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
 try{
  // Stub only the external origin; no real Google account or files are used.
  await ctx.route('https://drive.google.com/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<html><body>Synthetic PDF preview placeholder</body></html>'}))
  const page=await ctx.newPage()
  await page.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
  await page.locator('#email').fill(t.email);await page.locator('#password').fill(t.password)
  await page.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
  await page.getByRole('heading',{name:'แดชบอร์ดครูผู้รับการนิเทศ'}).waitFor({timeout:30000})
  await page.getByRole('navigation',{name:touch?'เมนูมือถือ':'เมนูหลัก',exact:true}).getByRole('button',{name:'งานนิเทศ'}).click()
  await page.getByRole('button',{name:/Synthetic PDF UI cycle/}).click()
  const title='Synthetic PDF '+width
  await page.locator('#plan-method').selectOption('link')
  await page.locator('#evidence-title').fill(title);await page.locator('#evidence-url').fill('https://drive.google.com/file/d/ExampleFileId123/view?usp=sharing')
  await page.locator('form').filter({has:page.locator('#evidence-title')}).getByRole('button',{name:'บันทึกลิงก์ฉบับร่าง',exact:true}).click()
  const card=page.locator('article').filter({has:page.getByText(title,{exact:true})}).last()
  await card.getByRole('button',{name:'อ่าน PDF ในระบบ',exact:true}).click()
  const frame=card.locator('iframe');await frame.waitFor();await frame.contentFrame().getByText('Synthetic PDF preview placeholder',{exact:true}).waitFor();assert.equal(await frame.getAttribute('src'),'https://drive.google.com/file/d/ExampleFileId123/preview')
  await card.getByRole('button',{name:'ขยายพื้นที่อ่าน'}).click()
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow')
  await card.getByRole('button',{name:'ปิดตัวอ่าน PDF'}).click();assert.equal(await frame.count(),0)
  const send=card.getByRole('button',{name:'ยืนยันส่งหลักฐานให้ผู้นิเทศ'});assert(await send.isDisabled())
  await card.getByRole('checkbox').check();await send.click()
  await page.getByText('ส่งหลักฐานให้ผู้นิเทศแล้ว',{exact:true}).waitFor()
  const row=ok(await root.from('lesson_plans').select('status,external_share_confirmed').eq('assignment_id',assignment).eq('title',title).single());assert.equal(row.status,'submitted');assert.equal(row.external_share_confirmed,true)
  console.log('PASS PDF preview UI (mocked external origin), link creation and attested submission '+width+'x'+height)
 }finally{await ctx.close()}
}}finally{await browser.close()}
