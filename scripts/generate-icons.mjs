import {mkdirSync,writeFileSync} from 'node:fs'
import {deflateSync} from 'node:zlib'
const out=new URL('../public/icons/',import.meta.url);mkdirSync(out,{recursive:true})
const crc=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
const chunk=(type,data)=>{const b=Buffer.concat([Buffer.from(type),data]),h=Buffer.alloc(4),t=Buffer.alloc(4);h.writeUInt32BE(data.length);t.writeUInt32BE(crc(b));return Buffer.concat([h,b,t])}
const glyphs=['11110 11110','00001 10001','00001 10001','01110 11110','00001 10100','00001 10010','11110 10001'].map(s=>s.replace(' ','0'))
for(const n of [192,512,180]){const data=Buffer.alloc(n*(1+n*3));const unit=Math.floor(n/18),w=11*unit,h=7*unit;const ox=Math.floor((n-w)/2),oy=Math.floor((n-h)/2);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let col=[22,59,100];const xx=Math.floor((x-ox)/unit),yy=Math.floor((y-oy)/unit);if(xx>=0&&xx<11&&yy>=0&&yy<7&&glyphs[yy][xx]==='1')col=[229,180,79];const at=y*(1+n*3)+1+x*3;data.set(col,at)}const ih=Buffer.alloc(13);ih.writeUInt32BE(n);ih.writeUInt32BE(n,4);ih[8]=8;ih[9]=2;writeFileSync(new URL('icon-'+n+'.png',out),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]))}
