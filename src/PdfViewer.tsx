import {useEffect,useState} from 'react'
import {drivePdfPreview,normalizeEvidenceUrl} from './evidenceLinks'
export function PdfViewer({url,title}:{url:string;title:string}){
 const [open,setOpen]=useState(false),[large,setLarge]=useState(false)
 const preview=drivePdfPreview(url),original=normalizeEvidenceUrl(url,'plan')
 useEffect(()=>{setOpen(false);setLarge(false)},[url])
 if(!preview||!original)return <p className="error" role="alert">ลิงก์ PDF ไม่ถูกต้อง</p>
 return <section className="space-y-3 rounded-xl border border-slate-200 p-3 min-w-0">
 <div className="flex flex-wrap gap-2 items-center"><button type="button" className="secondary" aria-expanded={open} onClick={()=>{setOpen(x=>!x);setLarge(false)}}>{open?'ปิดตัวอ่าน PDF':'อ่าน PDF ในระบบ'}</button><a className="secondary" href={original} target="_blank" rel="noopener noreferrer">เปิดต้นฉบับใน Google Drive</a>{open&&<button type="button" className="secondary" aria-pressed={large} onClick={()=>setLarge(x=>!x)}>{large?'ขนาดปกติ':'ขยายพื้นที่อ่าน'}</button>}</div>
 {open&&<><p className="text-xs text-slate-600">ตัวอ่านจาก Google Drive: เลื่อนหน้าและซูมตามที่ตัวอ่านรองรับ หากไม่แสดงไฟล์ ให้เปิดต้นฉบับและเข้าสู่บัญชี Google ที่ได้รับสิทธิ์</p><iframe title={'อ่าน PDF: '+title} src={preview} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin" loading="lazy" className="w-full rounded-lg border border-slate-200 bg-white" style={{height:large?'min(85dvh, 1050px)':'clamp(360px,65dvh,760px)'}}/></>}
 </section>
}
