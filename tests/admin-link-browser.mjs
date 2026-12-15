import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'Local stack only')
const root=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{if(r.error)throw Error('Local fixture failed: '+(r.error.code||'unknown'));return r.data}
const schoolName='Synthetic Admin link '+randomUUID()
const school=ok(await root.from('schools').insert({name:schoolName}).select('id').single()).id
async function auth(){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa1!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;return {email,password,id}}
const admin=await auth()
ok(await root.from('profiles').insert({id:admin.id,display_name:'Synthetic central Admin'}))
ok(await root.from('user_roles').insert({user_id:admin.id,school_id:null,role:'admin'}))
const browser=await chromium.launch({headless:true})
try{for(const [width,height,touch,role] of [[390,844,true,'teacher'],[1024,768,true,'supervisor'],[1440,900,false,'director']]){
 const u=await auth(),display='Synthetic link '+role+' '+randomUUID(),ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
 try{
  const p=await ctx.newPage();await p.goto(process.env.PREVIEW_URL||'http://127.0.0.1:4173/digital-supervision-3r-web/')
  await p.locator('#email').fill(admin.email);await p.locator('#password').fill(admin.password);await p.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
  await p.getByRole('heading',{name:'แดชบอร์ดผู้ดูแลระบบ'}).waitFor({timeout:30000})
  await p.getByRole('navigation',{name:touch?'เมนูมือถือ':'เมนูหลัก',exact:true}).getByRole('button',{name:'จัดการผู้ใช้',exact:true}).click()
  if(process.env.EXPECT_CREATION_DISABLED==='1'){assert.equal(await p.locator('#account-mode').inputValue(),'existing');assert.equal(await p.locator('#account-mode option[value=new]').isDisabled(),true);assert.equal(await p.locator('#new-password').count(),0);await p.getByText('ระบบสร้างบัญชีใหม่ยังไม่เปิดใช้งาน ขณะนี้รองรับเฉพาะการผูกบัญชีเดิมที่มีอยู่แล้ว',{exact:true}).waitFor();console.log('PASS default release gate '+role)}
  await p.locator('#account-mode').selectOption('existing');await p.locator('#link-email').fill(u.email);await p.locator('#link-name').fill(display)
  await p.locator('#link-school').selectOption(school);await p.locator('#link-role').selectOption(role)
  await p.getByRole('button',{name:'ผูกบัญชีและกำหนดสิทธิ์',exact:true}).click()
  await p.getByText('ผูกบัญชีและกำหนดบทบาทแล้ว',{exact:true}).waitFor()
  const linked=ok(await root.from('user_roles').select('school_id,role,active').eq('user_id',u.id).single());assert.equal(linked.school_id,school);assert.equal(linked.role,role);assert.equal(linked.active,true)
  await p.locator('#school-filter').selectOption(schoolName)
  await p.getByText(display,{exact:true}).waitFor()
  if(role==='supervisor'){
   const position=p.locator('#sup-pos-'+u.id)
   await position.selectOption('academic_head')
   await position.locator('../..').getByRole('button',{name:'บันทึกตำแหน่ง',exact:true}).click()
   await p.getByText('กำหนดตำแหน่งผู้นิเทศแล้ว',{exact:true}).waitFor()
   assert.equal(ok(await root.from('user_roles').select('supervisor_position').eq('user_id',u.id).single()).supervisor_position,'academic_head')
  }
  if(role==='teacher'&&!process.env.EXPECT_CREATION_DISABLED){
   const account=p.getByText(display,{exact:true}).locator('..')
   await account.getByRole('button',{name:'ยกเลิกสิทธิ์เข้าใช้งาน',exact:true}).click()
   const remove=p.getByRole('form',{name:'ยืนยันยกเลิกสิทธิ์',exact:true})
   const save=remove.getByRole('button',{name:'บันทึกการเปลี่ยนสิทธิ์',exact:true})
   assert.equal(await save.isEnabled(),false)
   await remove.getByRole('checkbox').check();await save.click()
   await p.getByText('ยกเลิกสิทธิ์เข้าใช้งานแล้ว ประวัติงานยังอยู่',{exact:true}).waitFor()
   assert.equal(ok(await root.from('user_roles').select('active').eq('user_id',u.id).single()).active,false)
   await account.getByRole('button',{name:'กำหนดสิทธิ์ใหม่',exact:true}).click()
   const reassign=p.getByRole('form',{name:'กำหนดสิทธิ์ใหม่',exact:true})
   await reassign.getByRole('checkbox').check();await reassign.getByRole('button',{name:'บันทึกการเปลี่ยนสิทธิ์',exact:true}).click()
   await p.getByText('กำหนดสิทธิ์และเปิดใช้งานแล้ว',{exact:true}).waitFor()
   assert.equal(ok(await root.from('user_roles').select('active').eq('user_id',u.id).single()).active,true)
  }
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
  const c=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false}});try{assert.equal(ok(await c.auth.signInWithPassword({email:u.email,password:u.password})).user.id,u.id)}finally{await c.auth.signOut()}
  console.log('PASS Admin website email linking and login '+role+' '+width+'x'+height)
 }finally{await ctx.close()}
}}finally{await browser.close()}
