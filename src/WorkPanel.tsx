import {useEffect,useState,type FormEvent} from 'react'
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
type Draft={id:string;title:string;status:string}
const statuses:Record<string,string>={assigned:'ได้รับมอบหมาย',in_progress:'กำลังดำเนินการ',completed:'เสร็จสิ้น',cancelled:'ยกเลิก',draft:'ฉบับร่าง',submitted:'ส่งแล้ว'}
export function WorkPanel({role,uid}:{role:Role;uid:string}){return role==='admin'?<AdminPanel/>:<SupervisionPanel role={role} uid={uid}/>}
function SupervisionPanel({role,uid}:{role:Exclude<Role,'admin'>;uid:string}){
 const [pilotEnabled,setPilotEnabled]=useState(false)
 const [rows,setRows]=useState<Row[]>([]),[cycles,setCycles]=useState<Cycle[]>([]),[drafts,setDrafts]=useState<Draft[]>([]),[selected,setSelected]=useState(''),[title,setTitle]=useState(''),[reflection,setReflection]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0)
 useEffect(()=>{let live=true;setLoading(true);setError('');async function load(){try{const [a,c,pilot]=await Promise.all([supabase.from('supervision_assignments').select('id,status,cycle_id,supervisor_id').order('created_at',{ascending:false}),supabase.from('supervision_cycles').select('id,title,starts_on,ends_on,status'),role==='director'||role==='supervisor'?supabase.from('approved_assessment_rubrics').select('rubric_version').limit(1):Promise.resolve({data:[],error:null})]);if(a.error||c.error)throw Error('load');if(live){setRows(a.data||[]);setCycles(c.data||[]);setPilotEnabled(!pilot.error&&Boolean(pilot.data?.length))}}catch{if(live){setPilotEnabled(false);setError('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่')}}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[role,refresh])
 useEffect(()=>{let live=true;setDrafts([]);if(!selected)return;supabase.from('lesson_plans').select('id,title,status').eq('assignment_id',selected).then(r=>{if(live){if(r.error)setError('โหลดแผนการสอนไม่สำเร็จ');else setDrafts(r.data||[])}});return()=>{live=false}},[selected,refresh])
 async function save(e:FormEvent,kind:'plan'|'reflection'){e.preventDefault();if(!selected||role!=='teacher'||busy)return;setBusy(true);setError('');setNotice('');try{const r=kind==='plan'?await supabase.from('lesson_plans').insert({assignment_id:selected,title:title.trim()}):await supabase.from('reflections').insert({assignment_id:selected,body:reflection.trim()});if(r.error)throw r.error;setNotice('บันทึกฉบับร่างแล้ว');if(kind==='plan')setTitle('');else setReflection('');setRefresh(x=>x+1)}catch{setError('บันทึกไม่สำเร็จ ตรวจสอบสิทธิ์และสถานะรอบการนิเทศ')}finally{setBusy(false)}}
 const selectedRow=rows.find(row=>row.id===selected)
 const selectedCycle=cycles.find(c=>c.id===selectedRow?.cycle_id)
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
 return <section className="mt-5 space-y-4">{role==='director'&&<PlanningPanel pilotEnabled={pilotEnabled} refresh={refresh} onChange={()=>setRefresh(x=>x+1)}/>}<div className="flex items-center justify-between gap-3"><h2 className="font-bold">รายการตามสิทธิ์ของคุณ</h2><button className="secondary" disabled={loading||busy} onClick={()=>setRefresh(x=>x+1)}>รีเฟรช</button></div>{loading&&<p role="status">กำลังโหลด…</p>}{error&&<p className="error" role="alert">{error}</p>}{notice&&<p role="status" className="notice">{notice}</p>}
 <>{!loading&&!rows.length&&!error&&<article className="metric">ยังไม่มีงานนิเทศที่เข้าถึงได้</article>}{rows.map(r=>{const c=cycles.find(x=>x.id===r.cycle_id);return <button type="button" className={'work-card '+(selected===r.id?'work-selected':'')} key={r.id} onClick={()=>{setSelected(r.id);setTitle('');setReflection('');setNotice('');setError('')}}><strong>{c?.title||'รอบการนิเทศ'}</strong><span className="text-sm">{statuses[r.status]||r.status}</span><span className="text-xs text-slate-500">{c?c.starts_on+' – '+c.ends_on:''}</span></button>})}
 {selected&&<article className="metric"><h3 className="font-bold">แผนการจัดการเรียนรู้</h3>{drafts.length?drafts.map(d=><p key={d.id}>{d.title} · {statuses[d.status]||d.status}</p>):<p className="text-sm text-slate-500">ยังไม่มีรายการที่เข้าถึงได้</p>}{role==='teacher'&&<><form className="space-y-3" onSubmit={e=>void save(e,'plan')}><label className="block font-semibold" htmlFor="draft-title">ชื่อแผนการสอน (ฉบับร่าง)</label><input className="field" id="draft-title" value={title} maxLength={200} required onChange={e=>setTitle(e.target.value)}/><button className="primary w-full" disabled={busy||!title.trim()}>บันทึกฉบับร่าง</button></form><form className="space-y-3" onSubmit={e=>void save(e,'reflection')}><label className="block font-semibold" htmlFor="reflection">บันทึกสะท้อนคิด (ฉบับร่าง)</label><textarea className="field" id="reflection" rows={4} maxLength={20000} required value={reflection} onChange={e=>setReflection(e.target.value)}/><button className="primary w-full" disabled={busy||!reflection.trim()}>บันทึกสะท้อนคิด</button></form></>}<ReflectionPanel key={selected+"-reflection"} assignmentId={selected} role={workRole} refresh={refresh}/><EvidencePanel key={selected} assignmentId={selected} role={workRole} refresh={refresh}/><ConversationPanel key={selected+"-conversation"} assignmentId={selected} role={workRole}/><AssessmentPanel key={selected+"-assessment"} assignmentId={selected} role={workRole}/><DevelopmentPanel key={selected+"-development"} assignmentId={selected} role={workRole}/>{canComplete&&<section className="space-y-2 border-t border-slate-200 pt-4"><h3 className="font-bold">ยืนยันการนิเทศรายครู</h3><p className="text-sm text-slate-600">ครูต้องส่งแผนการสอน คลิป และบันทึกสะท้อนคิด ส่วนผู้นิเทศต้องเผยแพร่ผลประเมินก่อนยืนยัน</p><button type="button" className="primary" disabled={busy||loading} onClick={()=>void complete()}>ยืนยันนิเทศเสร็จ</button></section>}{selectedRow?.status==='completed'&&<p className="notice">นิเทศเสร็จแล้ว อ่านผลย้อนหลังได้</p>}</article>}</>
 </section>
}
