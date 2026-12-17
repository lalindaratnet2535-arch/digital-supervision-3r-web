import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const url=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
assert(url&&['localhost','127.0.0.1'].includes(new URL(url).hostname)&&pub?.startsWith('sb_publishable_')&&secret,'Local stack only')
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=r=>{if(r.error)throw Error('Local fixture error');return r.data}
const school=ok(await admin.from('schools').insert({name:'Synthetic mobile UI school'}).select('id').single())
const email='mobile-'+randomUUID()+'@example.test',password=randomBytes(32).toString('hex')+'Aa!'
const u=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user
ok(await admin.from('profiles').insert({id:u.id,display_name:'Synthetic mobile teacher'}))
ok(await admin.from('user_roles').insert({user_id:u.id,role:'teacher',school_id:school.id}))
const browser=await chromium.launch({headless:true})
const emblemName='ตรามหาวิทยาลัยเทคโนโลยีราชมงคลรัตนโกสินทร์'
async function assertBrand(brand,label){
 const img=brand.getByRole('img',{name:emblemName})
 await img.waitFor({state:'visible'})
 await img.evaluate(el=>el.decode())
 const title=brand.getByText('ระบบนิเทศการสอนดิจิทัลเชิงตอบโต้',{exact:true})
 const [logoBox,titleBox]=await Promise.all([img.boundingBox(),title.boundingBox()])
 assert(logoBox&&titleBox&&logoBox.x+logoBox.width<titleBox.x,'Emblem overlaps the title: '+label)
 assert(Math.abs(logoBox.width/logoBox.height-744/1024)<0.02,'Emblem is stretched: '+label)
}
try{
 for(const {width,height,touch,label} of [
  {width:360,height:800,touch:true,label:'phone-small'},
  {width:390,height:844,touch:true,label:'phone'},
  {width:768,height:1024,touch:true,label:'tablet-portrait'},
  {width:1024,height:768,touch:true,label:'tablet-landscape'},
  {width:1024,height:1366,touch:true,label:'large-tablet-portrait'},
  {width:1366,height:1024,touch:true,label:'large-tablet-landscape'},
  {width:1440,height:900,touch:false,label:'desktop'}
 ]) {
  const bottom=width<=1024||touch;
  const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch})
  try{
   const p=await ctx.newPage();await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/',{waitUntil:'domcontentloaded'})
   await p.locator('#email').waitFor();const guest=p.getByRole('navigation',{name:'เมนูมือถือก่อนเข้าสู่ระบบ',includeHidden:true})
   assert.equal(await guest.isVisible(),bottom)
   await assertBrand(p.locator('#guest-about'),label)
   if(bottom){assert.equal(await guest.locator('svg:visible').count(),3);await guest.getByRole('button',{name:'เกี่ยวกับระบบ'}).click();await guest.getByRole('button',{name:'เข้าสู่ระบบ'}).click()}
   await p.locator('#email').fill(email);await p.locator('#password').fill(password);await p.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
   await p.getByRole('heading',{name:'แดชบอร์ดครูผู้รับการนิเทศ'}).waitFor({timeout:30000})
   const mobile=p.getByRole('navigation',{name:'เมนูมือถือ',exact:true,includeHidden:true})
   const side=p.getByRole('navigation',{name:'เมนูหลัก',exact:true,includeHidden:true})
   assert.equal(await mobile.isVisible(),bottom);assert.equal(await side.isVisible(),!bottom)
   if(!bottom)await assertBrand(p.locator('.dashboard aside'),label)
   const bar=bottom?mobile:side
   assert.equal(await bar.locator('svg:visible').count(),4)
   assert.deepEqual((await bar.getByRole('button').allTextContents()).map(s=>s.trim()),['หน้าหลัก','งานนิเทศ','ปฏิทิน','บัญชี'])
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow: '+label)
   if(touch&&width>=601){assert.equal(await p.locator('.metric-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3,'Tablet card columns')}
   if(bottom){const box=await mobile.boundingBox();assert(box&&Math.abs(box.y+box.height-height)<2,'Bottom menu not fixed to viewport')}
   await bar.getByRole('button',{name:'งานนิเทศ'}).click();await p.getByRole('heading',{name:'งานนิเทศ',exact:true}).waitFor()
   await bar.getByRole('button',{name:'ปฏิทิน',exact:true}).click();await p.getByRole('heading',{name:'กำหนดการนิเทศรายเดือน'}).waitFor()
   await bar.getByRole('button',{name:'บัญชี'}).click();await p.getByRole('heading',{name:'บัญชีของฉัน'}).waitFor()
   await p.getByRole('button',{name:'ออกจากระบบ'}).click();await p.locator('#email').waitFor()
   console.log('PASS actual local login, SVG navigation, tabs and logout '+label+' '+width+'x'+height)
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
