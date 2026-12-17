import {useEffect,useState} from 'react'
import {supabase} from './lib/supabase'

type Feedback={id:string;assignment_id:string;body:string;created_at:string}

export function FeedbackOverview({uid,refresh,onOpen}:{uid:string;refresh:number;onOpen:(assignmentId?:string)=>void}){
 const [rows,setRows]=useState<Feedback[]>([])
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading')
 useEffect(()=>{
  let live=true,running=false
  async function load(){
   if(running)return
   running=true
   try{
    const r=await supabase.from('messages').select('id,assignment_id,body,created_at,supervision_assignments!inner(id)')
     .eq('supervision_assignments.teacher_id',uid).neq('sender_id',uid)
     .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(3)
    if(r.error)throw r.error
    if(live){setRows(r.data??[]);setState('ready')}
   }catch{if(live){setRows([]);setState('error')}}finally{running=false}
  }
  void load()
  const visibleLoad=()=>{if(document.visibilityState==='visible')void load()}
  const timer=window.setInterval(visibleLoad,10000)
  window.addEventListener('focus',visibleLoad)
  return()=>{live=false;window.clearInterval(timer);window.removeEventListener('focus',visibleLoad)}
 },[uid,refresh])
 return <section className="metric mt-4 space-y-2" aria-label="ข้อเสนอแนะจากผู้นิเทศ">
  <h3 className="font-semibold">ข้อเสนอแนะจากผู้นิเทศ</h3>
  {state==='loading'?<p role="status" className="text-sm">กำลังโหลดข้อเสนอแนะ…</p>:state==='error'?<p role="alert" className="error">โหลดข้อเสนอแนะไม่สำเร็จ ลองกดรีเฟรช</p>:!rows.length?<p className="text-sm text-slate-600">ยังไม่มีข้อความจากผู้นิเทศ</p>:rows.map(row=><article key={row.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
   <p className="font-semibold text-xs">ผู้นิเทศ · {new Date(row.created_at).toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'})}</p>
   <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm">{row.body.length>280?row.body.slice(0,280)+'…':row.body}</p>
   <button type="button" className="secondary" onClick={()=>onOpen(row.assignment_id)}>อ่านและตอบกลับในงานนี้</button>
  </article>)}
  <button type="button" className="secondary" onClick={()=>onOpen()}>เปิดช่องสนทนางานนิเทศ</button>
 </section>
}
