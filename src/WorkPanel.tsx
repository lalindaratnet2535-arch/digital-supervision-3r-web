import {useEffect,useState} from 'react'
import {supabase} from './lib/supabase'
import type {Role} from './roles'
import {EvidencePanel} from './EvidencePanel'
import {PlanningPanel} from './PlanningPanel'
import {AdminPanel} from './AdminPanel'
import {ReflectionPanel} from './ReflectionPanel'
import {ConversationPanel} from './ConversationPanel'
import {AssessmentPanel} from './AssessmentPanel'
import {DevelopmentPanel} from './DevelopmentPanel'
type Row={id:string;status:string;cycle_id:string;supervisor_id:string}
type Cycle={id:string;title:string;starts_on:string;ends_on:string;status:string}
export type WorkShortcut='assignments'|'evidence'|'video'|'reflections'|'messages'
const statuses:Record<string,string>={assigned:'ได้รับมอบหมาย',in_progress:'กำลังดำเนินการ',completed:'เสร็จสิ้น',cancelled:'ยกเลิก',draft:'ฉบับร่าง',submitted:'ส่งแล้ว'}
type WorkPerson={name:string;school:string}
export function WorkPanel({role,uid,shortcut='assignments',person}:{role:Role;uid:string;shortcut?:WorkShortcut;person:WorkPerson}){return role==='admin'?<AdminPanel/>:<SupervisionPanel role={role} uid={uid} shortcut={shortcut} person={person}/>}
function SupervisionPanel({role,uid,shortcut,person}:{role:Exclude<Role,'admin'>;uid:string;shortcut:WorkShortcut;person:WorkPerson}){
 const [pilotEnabled,setPilotEnabled]=useState(false)
 const [rows,setRows]=useState<Row[]>([]),[cycles,setCycles]=useState<Cycle[]>([]),[selected,setSelected]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0)
 useEffect(()=>{let live=true;setLoading(true);setError('');async function load(){try{const [a,c,pilot]=await Promise.all([supabase.from('supervision_assignments').select('id,status,cycle_id,supervisor_id').order('created_at',{ascending:false}),supabase.from('supervision_cycles').select('id,title,starts_on,ends_on,status'),role==='director'||role==='supervisor'?supabase.from('approved_assessment_rubrics').select('rubric_version').limit(1):Promise.resolve({data:[],error:null})]);if(a.error||c.error)throw Error('load');if(live){setRows(a.data||[]);setCycles(c.data||[]);setPilotEnabled(!pilot.error&&Boolean(pilot.data?.length))}}catch{if(live){setPilotEnabled(false);setError('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่')}}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[role,refresh])
 const activeRows=rows.filter(row=>['assigned','in_progress'].includes(row.status)&&cycles.some(c=>c.id===row.cycle_id&&c.status==='active'))
 const onlyOpenId=activeRows.length===1?activeRows[0].id:''
 useEffect(()=>{if(role==='teacher'&&shortcut!=='assignments'&&!loading&&onlyOpenId)setSelected(current=>current||onlyOpenId)},[role,shortcut,loading,onlyOpenId])
 useEffect(()=>{if(!selected||role!=='teacher'||shortcut==='assignments')return
  const x=requestAnimationFrame(()=>document.getElementById('work-'+(shortcut==='video'?'evidence':shortcut))?.scrollIntoView({block:'start'}))
  return()=>cancelAnimationFrame(x)
 },[selected,shortcut,role])
 const selectedRow=rows.find(row=>row.id===selected)
 const selectedCycle=cycles.find(c=>c.id===selectedRow?.cycle_id)
 const canSubmit=role==='teacher'&&selectedCycle?.status==='active'&&['assigned','in_progress'].includes(selectedRow?.status??'')
 const canComplete=pilotEnabled&&selectedCycle?.status==='active'&&selectedRow?.supervisor_id===uid&&(role==='supervisor'||role==='director')&&['assigned','in_progress'].includes(selectedRow.status)
 async function complete(){
  if(!canComplete||busy||!selected||!window.confirm('ยืนยันว่าการนิเทศครูคนนี้เสร็จแล้ว? เมื่อยืนยันจะไม่สามารถเพิ่มหรือแก้ไขงานรายการนี้ได้'))return
  setBusy(true);setError('');setNotice('')
  try{
   const r=await supabase.rpc('complete_supervision_assignment',{p_assignment_id:selected})
   if(r.error?.code==='23514'){setError('ยังยืนยันไม่ได้ ตรวจว่าครูส่งแผนการสอน คลิป และบันทึกสะท้อนคิดแล้ว และผู้นิเทศเผยแพร่ผลประเมินแล้ว');return}
   if(r.error||!r.data)throw Error('completion')
   setNotice('ยืนยันนิเทศเสร็จแล้ว');setRefresh(x=>x+1)
  }catch{setError('ยืนยันไม่สำเร็จ กรุณาอัปเดตสถานะงานและตรวจสอบสิทธิ์')}finally{setBusy(false)}
 }
 const workRole=role==='director'&&rows.some(row=>row.id===selected&&row.supervisor_id===uid)?'supervisor':role
 return <section className="mt-5 space-y-4">{role==='director'&&<PlanningPanel pilotEnabled={pilotEnabled} refresh={refresh} onChange={()=>setRefresh(x=>x+1)}/>}<div className="flex items-center justify-between gap-3"><h2 className="font-bold">{role==='teacher'?'งานนิเทศของฉัน':'รายการตามสิทธิ์ของคุณ'}</h2><button className="secondary" disabled={loading||busy} onClick={()=>setRefresh(x=>x+1)}>รีเฟรช</button></div>{role==='teacher'&&<section className="metric" aria-label="ข้อมูลผู้รับการนิเทศ"><h3 className="font-semibold">ข้อมูลผู้รับการนิเทศ</h3><dl className="grid gap-2 sm:grid-cols-2"><div><dt className="text-sm text-slate-600">ชื่อผู้รับการนิเทศ</dt><dd className="break-words">{person.name}</dd></div><div><dt className="text-sm text-slate-600">โรงเรียน</dt><dd className="break-words">{person.school}</dd></div>{selectedCycle&&<><div><dt className="text-sm text-slate-600">รอบนิเทศ</dt><dd>{selectedCycle.title}</dd></div><div><dt className="text-sm text-slate-600">ช่วงดำเนินการ</dt><dd>{selectedCycle.starts_on} ถึง {selectedCycle.ends_on}</dd></div></>}</dl></section>}{loading&&<p role="status">กำลังโหลด…</p>}{error&&<p className="error" role="alert">{error}</p>}{notice&&<p role="status" className="notice">{notice}</p>}
 <>{!loading&&!rows.length&&!error&&<article className="metric"><p>ยังไม่มีงานนิเทศที่เข้าถึงได้</p>{role==='teacher'&&<p className="text-sm text-slate-600">ยังส่ง PDF แนบลิงก์ หรือพิมพ์ตอบไม่ได้ ให้ ผอ. ตรวจว่ามอบหมายงานให้บัญชีครูนี้แล้วและเปิดรอบนิเทศ</p>}</article>}{role==='teacher'&&!loading&&!error&&rows.length>0&&!selectedRow&&<p className="text-sm text-slate-600">{activeRows.length?'เลือกรอบนิเทศที่เปิดอยู่เพื่อส่งหลักฐานหรือพิมพ์ตอบ':'ยังไม่มีงานที่เปิดให้ส่งหลักฐาน เลือกรายการเพื่อดูงานเดิมได้'}</p>}{rows.map(r=>{const c=cycles.find(x=>x.id===r.cycle_id);return <button type="button" className={'work-card '+(selected===r.id?'work-selected':'')} key={r.id} onClick={()=>{setSelected(r.id);setNotice('');setError('')}}><strong>{c?.title||'รอบการนิเทศ'}</strong><span className="text-sm">{statuses[r.status]||r.status}</span><span className="text-xs text-slate-500">{c?c.starts_on+' – '+c.ends_on:''}{role==='teacher'&&c?.status==='active'&&['assigned','in_progress'].includes(r.status)?' · เปิดรับหลักฐาน':''}</span></button>})}
 {selectedRow&&<article className="metric">
 <h3 className="font-bold">{selectedCycle?.title||'รายละเอียดงานนิเทศ'}</h3>
 {role==='teacher'&&<>
 <nav aria-label="หัวข้องานนิเทศ" className="flex flex-wrap gap-2">{[['evidence','แผน PDF และคลิป'],['reflections','บันทึกสะท้อนคิด'],['messages','ข้อความและแจ้งเตือน'],['results','ผลประเมิน'],['development','แผนพัฒนา']].map(([id,label])=><button key={id} type="button" className="secondary" onClick={()=>document.getElementById('work-'+id)?.scrollIntoView({block:'start'})}>{label}</button>)}</nav>
 {!canSubmit&&<p className="text-sm text-slate-600">หากรอบยังไม่เปิดหรือจบแล้ว สามารถอ่านข้อมูลที่มีได้ แต่ส่งหลักฐานใหม่ไม่ได้</p>}
 </>}
 {workRole==='supervisor'&&<nav aria-label="ทางลัดสำหรับผู้นิเทศ" className="flex flex-wrap gap-2">{[['evidence','เปิดหลักฐานของครู'],['messages','เขียนความคิดเห็นถึงครู']].map(([id,label])=><button key={id} type="button" className="secondary" onClick={()=>document.getElementById('work-'+id)?.scrollIntoView({block:'start'})}>{label}</button>)}</nav>}
 <div id="work-evidence" className="scroll-mt-4"><EvidencePanel key={selected} assignmentId={selected} role={workRole} refresh={refresh} writable={canSubmit} initialKind={shortcut==='video'?'video':'plan'}/></div>
 <div id="work-reflections" className="scroll-mt-4 space-y-2">
 <ReflectionPanel key={selected+"-reflection"} assignmentId={selected} role={workRole} refresh={refresh} writable={canSubmit}/></div>
 <div id="work-messages" className="scroll-mt-4"><ConversationPanel key={selected+"-conversation"} assignmentId={selected} role={workRole}/></div>
 <div id="work-results" className="scroll-mt-4"><AssessmentPanel key={selected+"-assessment"} assignmentId={selected} role={workRole}/></div>
 <div id="work-development" className="scroll-mt-4"><DevelopmentPanel key={selected+"-development"} assignmentId={selected} role={workRole}/></div>
 {canComplete&&<section className="space-y-2 border-t border-slate-200 pt-4"><h3 className="font-bold">ยืนยันการนิเทศรายครู</h3><p className="text-sm text-slate-600">ครูต้องส่งแผนการสอน คลิป และบันทึกสะท้อนคิด ส่วนผู้นิเทศต้องเผยแพร่ผลประเมินก่อนยืนยัน</p><button type="button" className="primary" disabled={busy||loading} onClick={()=>void complete()}>ยืนยันนิเทศเสร็จ</button></section>}{selectedRow?.status==='completed'&&<p className="notice">นิเทศเสร็จแล้ว อ่านผลย้อนหลังได้</p>}</article>}</>
 </section>
}
