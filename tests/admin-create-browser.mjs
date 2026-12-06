import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'Isolated local only')
const opts={auth:{persistSession:false,autoRefreshToken:false}}
const root=createClient(url,secret,opts)
const ok=r=>{if(r.error)throw Error('Synthetic fixture failed: '+(r.error.code||r.error.status||'unknown'));return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic direct onboarding school'}).select('id').single()).id
const pass=()=>randomBytes(20).toString('hex')+'Aa1!'
const admin={email:randomUUID()+'@example.test',password:pass()}
const aid=ok(await root.auth.admin.createUser({...admin,email_confirm:true})).user.id
ok(await root.from('profiles').insert({id:aid,display_name:'Synthetic direct onboarding admin'}))
ok(await root.from('user_roles').insert({user_id:aid,role:'admin',school_id:null}))
const browser=await chromium.launch({headless:true})
try{
 for(const [role,width,height,touch] of [['teacher',390,844,true],['supervisor',1024,768,true],['director',1440,900,false]]){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
 try{
 const p=await ctx.newPage()
 await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
 await p.locator('#email').fill(admin.email);await p.locator('#password').fill(admin.password);assert.equal(await p.locator('#password').getAttribute('type'),'password');const toggle=p.getByRole('button',{name:'แสดงรหัสผ่าน',exact:true});assert.equal(await toggle.textContent(),'');assert.equal(await toggle.locator('svg').count(),1);const toggleSize=await toggle.boundingBox();assert(toggleSize&&toggleSize.width>=44&&toggleSize.height>=44);const activeInput=await p.locator('#password').boundingBox();assert(activeInput&&toggleSize.x>=activeInput.x&&toggleSize.x+toggleSize.width<=activeInput.x+activeInput.width+1,'eye stays within password field');await toggle.click();assert.equal(await p.locator('#password').getAttribute('type'),'text');await p.getByRole('button',{name:'ซ่อนรหัสผ่าน',exact:true}).click();assert.equal(await p.locator('#password').getAttribute('type'),'password');await p.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
 await p.getByRole('navigation',{name:touch?'เมนูมือถือ':'เมนูหลัก',exact:true}).getByRole('button',{name:'จัดการผู้ใช้',exact:true}).click()
 const username='test_'+randomBytes(8).toString('hex'),email=username+'@users.edumentor.invalid',password=pass(),name='Synthetic direct '+role
 await p.locator('#link-email').fill(username);await p.locator('#new-password').fill(password);await p.locator('#link-name').fill(name);await p.locator('#link-school').selectOption(school);await p.locator('#link-role').selectOption(role)
 const form=p.locator('form').filter({has:p.locator('#account-mode')});assert.equal(await form.locator('#link-uid').count(),0);assert.equal(await form.locator('a[href*="supabase.com/dashboard"]').count(),0)
 await form.getByRole('button',{name:'แสดงรหัสผ่าน',exact:true}).click()
 assert.equal(await p.locator('#new-password').getAttribute('type'),'text')
 await form.getByRole('button',{name:'ซ่อนรหัสผ่าน',exact:true}).click()
 await form.getByRole('checkbox').check()
 await form.getByRole('button',{name:'สร้างบัญชีผู้ใช้งาน',exact:true}).click()
 await p.getByText('สร้างบัญชีและกำหนดสิทธิ์แล้ว สามารถเข้าสู่ระบบได้',{exact:true}).waitFor({timeout:30000})
 assert.equal(await p.locator('#new-password').inputValue(),'')
 const c=createClient(url,pub,opts);try{const u=ok(await c.auth.signInWithPassword({email,password})).user;const row=ok(await c.from('user_roles').select('school_id,role,active').eq('user_id',u.id).single());assert.equal(row.school_id,school);assert.equal(row.role,role);assert.equal(row.active,true)}finally{await c.auth.signOut()}
 const member=p.getByText(name,{exact:true})
 await member.waitFor()
 const nextPassword=pass()
 await member.locator('..').getByRole('button',{name:'รีเซ็ตรหัสผ่าน',exact:true}).click()
 const resetForm=p.getByRole('form',{name:'ตั้งรหัสผ่านใหม่',exact:true})
 await resetForm.locator('#reset-password').fill(nextPassword)
 assert.equal(await resetForm.locator('#reset-password').getAttribute('type'),'password')
 await resetForm.getByRole('button',{name:'แสดงรหัสผ่าน',exact:true}).click()
 assert.equal(await resetForm.locator('#reset-password').getAttribute('type'),'text')
 await resetForm.getByRole('button',{name:'ซ่อนรหัสผ่าน',exact:true}).click()
 const applyReset=resetForm.getByRole('button',{name:'ยืนยันตั้งรหัสผ่านใหม่',exact:true})
 assert.equal(await applyReset.isEnabled(),false)
 await resetForm.getByRole('checkbox').check()
 await applyReset.click()
 await p.getByText('ตั้งรหัสผ่านใหม่แล้ว',{exact:true}).waitFor()
 assert.equal(await p.locator('#reset-password').count(),0)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 const newContext=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
 try{const login=await newContext.newPage();await login.goto('http://127.0.0.1:4173/digital-supervision-3r-web/');await login.locator('#email').fill(username.toUpperCase());await login.locator('#password').fill(nextPassword);await login.locator('.login-form button[type=submit], .login-form button:not([type])').first().click();await login.getByRole('heading',{name:role==='teacher'?'แดชบอร์ดครูผู้รับการนิเทศ':role==='supervisor'?'แดชบอร์ดผู้นิเทศ':'แดชบอร์ดผู้บริหารสถานศึกษา'}).waitFor({timeout:30000})}finally{await newContext.close()}
 console.log('PASS single-step website username account creation and username login '+role+' '+width+'x'+height)
 }finally{await ctx.close()}
 }
}finally{await browser.close()}
