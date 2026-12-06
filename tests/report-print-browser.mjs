import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub&&secret,'Local stack only')
const root=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{if(r.error)throw Error('Local fixture failed: '+(r.error.code||'unknown'));return r.data}
const school=ok(await root.from('schools').insert({name:'Synthetic print school'}).select('id').single()).id
async function user(role){const email=randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa1!';const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id;ok(await root.from('profiles').insert({id,display_name:'Synthetic print '+role}));ok(await root.from('user_roles').insert({user_id:id,role,school_id:role==='admin'?null:school,supervisor_position:(role==='supervisor')?'academic_head':null}));return{email,password,id}}
const browser=await chromium.launch({headless:true})
try{
 for(const [role,width,height,touch] of [['admin',1440,900,false],['director',1024,768,true],['supervisor',390,844,true],['teacher',390,844,true]]){
 const u=await user(role),ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
 try{
 const page=await ctx.newPage()
 await page.addInitScript(()=>{window.__printCalls=0;window.print=()=>{window.__printCalls++}})
 await page.goto('http://127.0.0.1:4173/digital-supervision-3r-web/')
 await page.locator('#email').fill(u.email);await page.locator('#password').fill(u.password)
 await page.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
 const print=page.getByRole('button',{name:'พิมพ์ / บันทึก PDF',exact:true})
 await print.waitFor({timeout:30000})
 await page.waitForFunction(()=>{const button=[...document.querySelectorAll('.report-actions button')].find(b=>b.textContent.includes('PDF'));return button&&!button.disabled})
 assert.equal(await page.locator('.report-print-root [data-report-metric="plan"]').count(),role==='admin'?0:1)
 assert.equal(await page.locator('.report-print-root [data-report-metric="account-teacher"]').count(),role==='admin'?1:0)
 await print.click();assert.equal(await page.evaluate(()=>window.__printCalls),1)
 await page.emulateMedia({media:'print'})
 assert.equal(await page.locator('.report-print-root').isVisible(),true)
 assert.equal(await page.locator('.report-print-only').isVisible(),true)
 assert.equal(await page.locator('.welcome').isVisible(),false)
 assert.equal(await print.isVisible(),false)
 const pdf=await page.pdf({preferCSSPageSize:true,printBackground:false})
 assert.equal(pdf.subarray(0,4).toString(),'%PDF');assert(pdf.length>1000)
 console.log('PASS report-only print PDF '+role+' '+width+'x'+height)
 await page.emulateMedia({media:'screen'})
 assert.equal(await print.isVisible(),true)
 // A failed report request is not printable as a successful zero-count report.
 await page.route('**/rest/v1/'+(role==='admin'?'schools':'lesson_plans')+'?**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"message":"synthetic unavailable"}'}))
 await page.getByRole('button',{name:'อัปเดตรายงาน',exact:true}).click()
 await page.getByText('บางรายการโหลดไม่สำเร็จ แสดง — แทนการตีความว่าไม่มีข้อมูล กรุณาอัปเดตรายงานอีกครั้ง',{exact:true}).waitFor()
 assert.equal(await print.isDisabled(),true)
 console.log('PASS unavailable report print disabled '+role)
 }finally{await ctx.close()}
 }
}finally{await browser.close()}
