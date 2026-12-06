import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes} from 'node:crypto'
const base='http://127.0.0.1:4173/digital-supervision-3r-web/'
const browser=await chromium.launch({headless:true})
try{
 for(const [width,height] of [[390,844],[1024,768]]){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'allow'})
 try{
 const page=await ctx.newPage()
 await page.goto(base)
 await page.locator('#email').waitFor({timeout:30000})
 assert.equal(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches),true)
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overscrollBehaviorY),'contain')
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
 await page.reload()
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller))
 await page.locator('#email').waitFor()
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL),base+'sw.js')
 const manifest=await page.evaluate(async()=>await (await fetch('manifest.webmanifest')).json())
 assert.equal(new URL(manifest.start_url,base+'manifest.webmanifest').href,base)
 assert.equal(new URL(manifest.scope,base+'manifest.webmanifest').href,base)
 await ctx.setOffline(true)
 await page.reload({waitUntil:'domcontentloaded'})
 await page.getByRole('heading',{name:'ไม่สามารถเชื่อมต่อระบบได้'}).waitFor({timeout:15000})
 await ctx.setOffline(false)
 await page.getByRole('link',{name:'โหลดระบบใหม่'}).click()
 await page.locator('#email').waitFor({timeout:30000})
 const cacheContents=await page.evaluate(async()=>{const c=await caches.open('edumentor-offline-v3');return (await c.keys()).map(x=>x.url)})
 assert.deepEqual(cacheContents,[base+'offline.html'])
 console.log('PASS PWA service worker scope, offline notice, reconnect and privacy '+width+'x'+height)
 }finally{await ctx.close()}
 }
 const ctx=await browser.newContext({serviceWorkers:'block'})
 try{
 const page=await ctx.newPage()
 await page.route('**/assets/*.js',r=>r.abort())
 await page.goto(base)
 await page.getByRole('heading',{name:'ไม่สามารถเปิดระบบได้'}).waitFor({timeout:30000})
 await page.unroute('**/assets/*.js')
 await page.getByRole('link',{name:'โหลดระบบใหม่'}).click()
 await page.locator('#email').waitFor({timeout:30000})
 console.log('PASS startup failure and manual recovery')
 }finally{await ctx.close()}
 // Simulate Web Locks hanging across every navigation, including recovery.
 const stalled=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 try{
  const api=process.env.API_URL,pub=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,secret=process.env.SECRET_KEY||process.env.SERVICE_ROLE_KEY
  assert(api&&['localhost','127.0.0.1'].includes(new URL(api).hostname)&&pub&&secret,'isolated local only')
  const root=createClient(api,secret,{auth:{persistSession:false,autoRefreshToken:false}})
  const ok=r=>{assert(!r.error,'synthetic fixture failed');return r.data}
  const username='recovery_'+randomBytes(8).toString('hex'),email=username+'@users.edumentor.invalid',password=randomBytes(20).toString('hex')+'Aa1!'
  const school=ok(await root.from('schools').insert({name:'Synthetic recovery '+randomUUID()}).select('id').single()).id
  const id=ok(await root.auth.admin.createUser({email,password,email_confirm:true})).user.id
  ok(await root.from('profiles').insert({id,display_name:'Synthetic recovery teacher'}))
  ok(await root.from('user_roles').insert({user_id:id,school_id:school,role:'teacher'}))
  await stalled.addInitScript(()=>{
   localStorage.setItem('edumentor-recovery-test-sentinel','keep')
   if(navigator.locks){
    const request=navigator.locks.request.bind(navigator.locks)
    Object.defineProperty(navigator.locks,'request',{value:(name,...args)=>String(name).startsWith('lock:')?new Promise(()=>{}):request(name,...args)})
   }
  })
  const page=await stalled.newPage()
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.waitForURL('**/?auth-recovery=1',{timeout:25000})
  await page.locator('#email').waitFor({timeout:15000})
  assert.equal(await page.evaluate(()=>localStorage.getItem('edumentor-recovery-test-sentinel')),'keep')
  await page.locator('#email').fill(username)
  await page.locator('#password').fill(password)
  await page.locator('.login-form button[type=submit], .login-form button:not([type])').first().click()
  await page.getByRole('heading',{name:'แดชบอร์ดครูผู้รับการนิเทศ'}).waitFor({timeout:30000})
  assert.equal(await page.evaluate(()=>localStorage.getItem('edumentor-recovery-test-sentinel')),'keep')
  const refresh=page.getByRole('button',{name:'รีเฟรช',exact:true})
  await page.evaluate(()=>{window.__reportRefreshDocument='same'})
  const requested=page.waitForRequest(r=>r.method()==='HEAD'&&r.url().includes('/rest/v1/'))
  await refresh.click()
  await requested
  await page.getByRole('heading',{name:'แดชบอร์ดครูผู้รับการนิเทศ'}).waitFor()
  assert.equal(await page.evaluate(()=>window.__reportRefreshDocument),'same')
  assert.equal(await page.locator('#email').count(),0)
  console.log('PASS touch CSS and in-app dashboard refresh preserve recovery login without navigation')
  console.log('PASS automatic recovery under stuck Web Locks, real username login and role checks; no site data clear')
 }finally{await stalled.close()}
}finally{await browser.close()}
