import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const m=JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'))
assert.equal(m.display,'standalone');assert.equal(m.scope,'./');assert.equal(m.start_url,'./')
for(const n of [192,512,180]){const b=readFileSync('dist/icons/icon-'+n+'.png');assert.equal(b.readUInt32BE(16),n);assert.equal(b.readUInt32BE(20),n)}
const html=readFileSync('dist/index.html','utf8');assert(html.includes('/digital-supervision-3r-web/manifest.webmanifest'));assert(html.includes('Noto+Sans+Thai'));const sw=readFileSync('dist/sw.js','utf8');assert(sw.includes("r.mode!=='navigate'"));assert(sw.includes("cache:'no-store'"));assert(readFileSync('dist/offline.html','utf8').includes('ออฟไลน์'))
console.log('PWA static checks passed: scoped manifest, PNG icons, font link, network-only navigation and offline notice')
