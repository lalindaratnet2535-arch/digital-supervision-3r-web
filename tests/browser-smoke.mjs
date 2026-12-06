import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const url=process.env.PREVIEW_URL
assert(url&&new URL(url).protocol==='https:','HTTPS preview URL required')
const browser=await chromium.launch({headless:true})
try{
 for(const width of [360,390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<800,hasTouch:width<800,serviceWorkers:'allow'})
  try{
   const page=await ctx.newPage();const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});assert(res?.ok(),'Page HTTP request failed')
   await page.getByRole('heading',{name:'เข้าสู่ระบบ',exact:true}).waitFor({timeout:30000})
   assert(await page.locator('#email').isVisible());assert(await page.locator('#password').isVisible())
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
   assert(await page.evaluate(()=>getComputedStyle(document.body).fontFamily.includes('Noto Sans Thai')),'Font family')
   const manifest=await page.evaluate(async()=>{const href=document.querySelector('link[rel=manifest]').href;const r=await fetch(href);if(!r.ok)throw Error('manifest');return r.json()})
   assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./')
   await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Service worker timeout')),20000))]))
   await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'เข้าสู่ระบบ',exact:true}).waitFor({timeout:30000})
   assert(await page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),'Service worker control')
   if(width===390){await ctx.setOffline(true);await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await page.getByRole('heading',{name:'ยังไม่ได้เชื่อมต่ออินเทอร์เน็ต'}).waitFor({timeout:10000});console.log('PASS public offline fallback')}
   console.log('PASS hosted login layout, font declaration, manifest and service worker: '+width+'px')
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
