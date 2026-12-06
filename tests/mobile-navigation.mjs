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
try{
 for(const width of [360,390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<800,hasTouch:width<800})
  try{
   const p=await ctx.newPage();await p.goto('http://127.0.0.1:4173/digital-supervision-3r-web/',{waitUntil:'domcontentloaded'})
   await p.locator('#email').waitFor();const guest=p.getByRole('navigation',{name:'เมนูมือถือก่อนเข้าสู่ระบบ',includeHidden:true})
   assert.equal(await guest.isVisible(),width<800)
   if(width<800){assert.equal(await guest.locator('svg:visible').count(),3);await guest.getByRole('button',{name:'เกี่ยวกับระบบ'}).click();await guest.getByRole('button',{name:'เข้าสู่ระบบ'}).click()}
   await p.locator('#email').fill(email);await p.locator('#password').fill(password);await p.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).filter({hasNot:p.locator('svg')}).click()
   await p.getByRole('heading',{name:'แดชบอร์ดครูผู้รับการนิเทศ'}).waitFor({timeout:30000})
   const mobile=p.getByRole('navigation',{name:'เมนูมือถือ',exact:true,includeHidden:true})
   const side=p.getByRole('navigation',{name:'เมนูหลัก',exact:true,includeHidden:true})
   assert.equal(await mobile.isVisible(),width<800);assert.equal(await side.isVisible(),width>=800)
   const bar=width<800?mobile:side
   assert.equal(await bar.locator('svg:visible').count(),3)
   if(width<800){const box=await mobile.boundingBox();assert(box&&Math.abs(box.y+box.height-844)<2,'Bottom menu not fixed to viewport')}
   await bar.getByRole('button',{name:'งานนิเทศ'}).click();await p.getByRole('heading',{name:'งานนิเทศ',exact:true}).waitFor()
   await bar.getByRole('button',{name:'บัญชี'}).click();await p.getByRole('heading',{name:'บัญชีของฉัน'}).waitFor()
   await p.getByRole('button',{name:'ออกจากระบบ'}).click();await p.locator('#email').waitFor()
   console.log('PASS actual local login, SVG navigation, tabs and logout '+width+'px')
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
