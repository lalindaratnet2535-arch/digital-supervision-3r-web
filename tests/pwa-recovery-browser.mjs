import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const base='http://127.0.0.1:4173/digital-supervision-3r-web/'
const browser=await chromium.launch({headless:true})
try{
 for(const [width,height] of [[390,844],[1024,768]]){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'allow'})
 try{
 const page=await ctx.newPage()
 await page.goto(base)
 await page.locator('#email').waitFor({timeout:30000})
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
 // Simulate a browser-wide Web Locks stall during SDK session restoration.
 const stalled=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 try{
  await stalled.addInitScript(()=>{
   if(navigator.locks){
    const request=navigator.locks.request.bind(navigator.locks)
    Object.defineProperty(navigator.locks,'request',{value:(name,...args)=>String(name).startsWith('lock:sb-')?new Promise(()=>{}):request(name,...args)})
   }
  })
  const page=await stalled.newPage()
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.getByText('ไม่สามารถเริ่มต้นระบบได้ในเวลาที่กำหนด',{exact:true}).waitFor({timeout:20000})
  assert.equal(await page.locator('#email').count(),0)
  await page.getByRole('button',{name:'โหลดระบบใหม่'}).waitFor()
  await page.getByRole('link',{name:'ลองเปิดในเบราว์เซอร์'}).waitFor()
  console.log('PASS stalled Auth initialization presents bounded recovery without bypassing Auth')
 }finally{await stalled.close()}
}finally{await browser.close()}
