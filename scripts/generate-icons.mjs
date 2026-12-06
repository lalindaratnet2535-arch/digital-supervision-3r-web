import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {deflateSync,inflateSync} from 'node:zlib'
import assert from 'node:assert/strict'
const out=new URL('../public/icons/',import.meta.url);mkdirSync(out,{recursive:true})
const source=readFileSync(new URL('../assets/brand-icon.png',import.meta.url))
const signature=Buffer.from([137,80,78,71,13,10,26,10])
assert(source.subarray(0,8).equals(signature),'Source must be PNG')
const crc=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
const chunk=(type,data)=>{const b=Buffer.concat([Buffer.from(type),data]),h=Buffer.alloc(4),t=Buffer.alloc(4);h.writeUInt32BE(data.length);t.writeUInt32BE(crc(b));return Buffer.concat([h,b,t])}
let width=0,height=0;const parts=[]
for(let i=8;i<source.length;){const len=source.readUInt32BE(i),type=source.toString('ascii',i+4,i+8),data=source.subarray(i+8,i+8+len);assert(i+12+len<=source.length,'Malformed PNG');if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);assert(width===height&&width>0&&width<=4096&&data[8]===8&&data[9]===2&&data[10]===0&&data[11]===0&&data[12]===0,'Expected square noninterlaced RGB8 PNG')}if(type==='IDAT')parts.push(data);i+=12+len;if(type==='IEND')break}
assert(width>0&&parts.length,'Missing PNG data')
const stride=width*3,raw=inflateSync(Buffer.concat(parts));assert.equal(raw.length,height*(stride+1))
const rgb=Buffer.alloc(height*stride)
const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c}
for(let y=0;y<height;y++){const filter=raw[y*(stride+1)];assert(filter<=4);for(let x=0;x<stride;x++){const pos=y*stride+x,a=x>=3?rgb[pos-3]:0,b=y?rgb[pos-stride]:0,c=y&&x>=3?rgb[pos-stride-3]:0;const pred=filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c);rgb[pos]=(raw[y*(stride+1)+1+x]+pred)&255}}
function render(n,name,maskable=false){const data=Buffer.alloc(n*(1+n*3));const span=maskable?Math.floor(n*.70):n,offset=Math.floor((n-span)/2);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const at=y*(1+n*3)+1+x*3;if(x<offset||y<offset||x>=offset+span||y>=offset+span){data.fill(255,at,at+3);continue}const x0=Math.floor((x-offset)*width/span),x1=Math.max(x0+1,Math.floor((x-offset+1)*width/span)),y0=Math.floor((y-offset)*height/span),y1=Math.max(y0+1,Math.floor((y-offset+1)*height/span));let r=0,g=0,b=0,count=0;for(let j=y0;j<y1;j++)for(let k=x0;k<x1;k++){const pos=(j*width+k)*3;r+=rgb[pos];g+=rgb[pos+1];b+=rgb[pos+2];count++}data[at]=Math.round(r/count);data[at+1]=Math.round(g/count);data[at+2]=Math.round(b/count)}const ih=Buffer.alloc(13);ih.writeUInt32BE(n);ih.writeUInt32BE(n,4);ih[8]=8;ih[9]=2;writeFileSync(new URL(name,out),Buffer.concat([signature,chunk('IHDR',ih),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]))}
for(const n of [192,512,180])render(n,'icon-'+n+'.png')
render(32,'favicon-32.png');render(48,'favicon-48.png');render(512,'icon-maskable.png',true)
console.log('Generated favicon, Apple and PWA icons from original brand asset')
