import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const m=JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'))
assert.equal(m.display,'standalone');assert.equal(m.scope,'./');assert.equal(m.start_url,'./')
for(const n of [192,512,180]){const b=readFileSync('dist/icons/icon-'+n+'.png');assert.equal(b.readUInt32BE(16),n);assert.equal(b.readUInt32BE(20),n)}
const html=readFileSync('dist/index.html','utf8');assert(html.includes('/digital-supervision-3r-web/manifest.webmanifest'));assert(html.includes('Noto+Sans+Thai'));const sw=readFileSync('dist/sw.js','utf8');assert(sw.includes("r.mode!=='navigate'"));assert(sw.includes("cache:'no-store'"));assert(readFileSync('dist/offline.html','utf8').includes('ออฟไลน์'))
console.log('PWA static checks passed: scoped manifest, PNG icons, font link, network-only navigation and offline notice')

const nav=readFileSync('src/NavBar.tsx','utf8');assert(nav.includes('<svg'));assert(nav.includes('data-icon={t.icon}'));const app=readFileSync('src/App.tsx','utf8');assert(app.includes('<GuestNavigation/>'));assert(app.includes("label:'หน้าหลัก',icon:'home'"));assert(app.includes("label:'บัญชี',icon:'user'"));const css=readFileSync('src/styles.css','utf8');assert(css.includes('.dashboard > .bottom-nav,.guest-shell > .bottom-nav{display:flex'));assert(css.includes('env(safe-area-inset-bottom)'));console.log('Navigation static checks passed: inline SVG, guest and dashboard bars, safe area')

assert(css.includes('(max-width:1366px) and (pointer:coarse)'));assert(css.includes('(max-width:1366px) and (display-mode:standalone)'));console.log('Tablet layout rules present: touch and installed app, portrait and landscape')

for(const [name,n] of [['favicon-32.png',32],['favicon-48.png',48],['icon-maskable.png',512]]){const b=readFileSync('dist/icons/'+name);assert.equal(b.readUInt32BE(16),n);assert.equal(b.readUInt32BE(20),n)}
assert(html.includes('/digital-supervision-3r-web/icons/favicon-32.png'));assert(html.includes('/digital-supervision-3r-web/icons/favicon-48.png'));assert(m.icons.some(i=>i.src==='icons/icon-maskable.png'&&i.purpose==='maskable'));assert(readFileSync('assets/brand-icon.png').subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));console.log('Brand icon asset, favicon paths and maskable checks passed')

assert(html.includes('startup-status'));assert(sw.includes('edumentor-offline-v3'));assert(readFileSync('src/main.tsx','utf8').includes("updateViaCache:'none'"));console.log('PWA startup recovery static checks passed')
