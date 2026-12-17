import {useEffect,useRef,useState} from 'react'
import {supabase} from './lib/supabase'

export function PrivatePdfPreview({path,title}:{path:string;title:string}){
 const [url,setUrl]=useState('')
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState(false)
 const mounted=useRef(false)
 const objectUrl=useRef('')
 useEffect(()=>{
  mounted.current=true
  return()=>{mounted.current=false;if(objectUrl.current)URL.revokeObjectURL(objectUrl.current)}
 },[])
 async function open(){
  setLoading(true);setError(false)
  try{
   // Fetch with the viewer's session and existing storage policies; never make a public URL.
   const r=await supabase.storage.from('lesson-plans').download(path)
   if(r.error||!r.data||(await r.data.slice(0,5).text())!=='%PDF-')throw Error('pdf')
   if(!mounted.current)return
   objectUrl.current=URL.createObjectURL(new Blob([r.data],{type:'application/pdf'}))
   setUrl(objectUrl.current)
  }catch{if(mounted.current)setError(true)}
  finally{if(mounted.current)setLoading(false)}
 }
 function close(){
  if(objectUrl.current)URL.revokeObjectURL(objectUrl.current)
  objectUrl.current='';setUrl('')
 }
 return <div className="space-y-2 min-w-0">
  <button type="button" className="primary" aria-expanded={Boolean(url)} disabled={loading} onClick={()=>url?close():void open()}>{loading?'กำลังเปิดแผน PDF…':url?'ปิดตัวอ่าน PDF':'เปิดดูแผน PDF'}</button>
  {error&&<p className="error" role="alert">เปิดไฟล์ PDF ไม่สำเร็จ กรุณาตรวจสิทธิ์หรือกดโหลดหลักฐานอีกครั้ง</p>}
  {url&&<>
   <p className="text-xs text-slate-600">หากเครื่องนี้ไม่แสดงตัวอ่าน ให้เปิดในแท็บใหม่หรือดาวน์โหลดแผน PDF</p>
   <a className="secondary inline-block" href={url} target="_blank" rel="noopener noreferrer">เปิด PDF ในแท็บใหม่</a>
   <iframe title={'อ่านแผน PDF: '+title} src={url} referrerPolicy="no-referrer" className="w-full rounded-lg border border-slate-200 bg-white" style={{height:'clamp(360px,65dvh,760px)'}}/>
  </>}
 </div>
}
