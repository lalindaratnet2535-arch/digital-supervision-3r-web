import {useEffect,useState} from 'react'
import {EvidenceItem} from './EvidencePanel'
import {supabase} from './lib/supabase'

type Entry={id:string;assignment_id:string;title:string;status:string;object_path:string;external_url:string|null;kind:'plan'|'video'}
const noChange=()=>{}

// Query only submitted evidence for this teacher or the assigned reviewer.
// Database policies still enforce row access and private PDF download.
export function EvidenceOverview({role,uid,refresh,onOpenWork,onFeedback}:{role:'teacher'|'supervisor'|'director';uid:string;refresh:number;onOpenWork:()=>void;onFeedback:(assignmentId:string)=>void}){
 const [items,setItems]=useState<Entry[]>([]),[error,setError]=useState(false),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0)
 useEffect(()=>{
  let live=true,fetching=false
  const owner=role==='teacher'?'supervision_assignments.teacher_id':'supervision_assignments.supervisor_id'
  const columns='id,assignment_id,title,status,object_path,external_url,supervision_assignments!inner(id)'
  async function load(){
   if(fetching)return
   fetching=true
   try{
    const [p,v]=await Promise.all([
     supabase.from('lesson_plans').select(columns).eq(owner,uid).eq('status','submitted').order('created_at',{ascending:false}).limit(5),
     supabase.from('teaching_videos').select(columns).eq(owner,uid).eq('status','submitted').order('created_at',{ascending:false}).limit(5),
    ])
    if(p.error||v.error)throw Error('evidence')
    if(live){setItems([...(p.data||[]).map(x=>({...x,kind:'plan' as const})),...(v.data||[]).map(x=>({...x,kind:'video' as const}))]);setError(false)}
   }catch{if(live){setItems([]);setError(true)}}finally{fetching=false;if(live)setLoading(false)}
  }
  void load()
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load()},30000)
  return()=>{live=false;window.clearInterval(timer)}
 },[role,uid,refresh,revision])
 return <section className="metric mt-4 space-y-3" aria-label="แผนและคลิปที่ส่งแล้ว">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">แผนและคลิปที่ส่งแล้ว</h3><button type="button" className="secondary" onClick={()=>setRevision(x=>x+1)}>อัปเดตแผนและคลิป</button></div>
  <p className="text-sm text-slate-600">แสดงแผนและคลิปล่าสุดอย่างละไม่เกิน 5 รายการ {role==='teacher'?'ที่คุณส่ง':'จากงานที่คุณได้รับมอบหมายให้ตรวจ'} ดูย้อนหลังทั้งหมดได้ในงานนิเทศ</p>
  {loading?<p role="status" className="text-sm">กำลังโหลดแผนและคลิป…</p>:error?<p role="alert" className="error">โหลดแผนและคลิปไม่สำเร็จ กรุณากดอัปเดต</p>:items.length===0?<p className="text-sm text-slate-600">ยังไม่มีแผนหรือคลิปที่ส่งแล้วในงานของคุณ</p>:<div className="grid gap-3 md:grid-cols-2">{items.map(item=><div key={item.kind+item.id} className="grid gap-2 min-w-0"><EvidenceItem item={item} role={role} writable={false} summary onChange={noChange} refresh={refresh+revision}/>
   {role!=='teacher'&&<button type="button" className="secondary" onClick={()=>onFeedback(item.assignment_id)}>เขียนข้อเสนอแนะจากหลักฐานนี้</button>}
  </div>)}</div>}
  <button type="button" className="secondary" onClick={onOpenWork}>ดูหลักฐานทั้งหมดในงานนิเทศ</button>
 </section>
}
