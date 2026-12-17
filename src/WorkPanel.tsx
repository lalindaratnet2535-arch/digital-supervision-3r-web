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
type Readiness={plan:boolean;video:boolean;reflection:boolean;assessment:boolean}
const readyLabels=[['plan','แผนการสอน'],['video','คลิปการสอน'],['reflection','บันทึกสะท้อนคิด'],['assessment','ผลประเมินเผยแพร่แล้ว']] as const
const shortcutTo=(id:string)=>document.getElementById('work-'+id)?.scrollIntoView({block:'start'})
type Row={id:string;status:string;cycle_id:string;supervisor_id:string;teacher:{display_name:string}|null}
type Cycle={id:string;title:string;starts_on:string;ends_on:string;status:string}
export type WorkShortcut='assignments'|'evidence'|'attach-plan'|'video'|'reflections'|'messages'
const statuses:Record<string,string>={assigned:'ได้รับมอบหมาย',in_progress:'กำลังดำเนินการ',completed:'เสร็จสิ้น',cancelled:'ยกเลิก',draft:'ฉบับร่าง',submitted:'ส่งแล้ว'}
type WorkPerson={name:string;school:string}
export function WorkPanel({role,uid,shortcut='assignments',feedbackAssignment,person}:{role:Role;uid:string;shortcut?:WorkShortcut;feedbackAssignment?:string;person:WorkPerson}){return role==='admin'?<AdminPanel/>:<SupervisionPanel role={role} uid={uid} shortcut={shortcut} feedbackAssignment={feedbackAssignment} person={person}/>}
function SupervisionPanel({role,uid,shortcut,feedbackAssignment,person}:{role:Exclude<Role,'admin'>;uid:string;shortcut:WorkShortcut;feedbackAssignment?:string;person:WorkPerson}){
 const [pilotEnabled,setPilotEnabled]=useState(false)
 const [rows,setRows]=useState<Row[]>([]),[cycles,setCycles]=useState<Cycle[]>([]),[selected,setSelected]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0)
 useEffect(()=>{let live=true;setLoading(true);setError('');async function load(){try{const [a,c,pilot]=await Promise.all([supabase.from('supervision_assignments').select('id,status,cycle_id,supervisor_id,teacher:profiles!supervision_assignments_teacher_id_fkey(display_name)').order('created_at',{ascending:false}).returns<Row[]>(),supabase.from('supervision_cycles').select('id,title,starts_on,ends_on,status'),role==='director'||role==='supervisor'?supabase.from('approved_assessment_rubrics').select('rubric_version').limit(1):Promise.resolve({data:[],error:null})]);if(a.error||c.error)throw Error('load');if(live){setRows(a.data||[]);setCycles(c.data||[]);setPilotEnabled(!pilot.error&&Boolean(pilot.data?.length))}}catch{if(live){setPilotEnabled(false);setError('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่')}}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[role,refresh])
 const activeRows=rows.filter(row=>['assigned','in_progress'].includes(row.status)&&cycles.some(c=>c.id===row.cycle_id&&c.status==='active'))
 const onlyOpenId=activeRows.length===1?activeRows[0].id:''
 const [uploadChoice,setUploadChoice]=useState('')
 const uploadShortcut=role==='teacher'&&(shortcut==='attach-plan'||shortcut==='video')
 const activeChoice=activeRows.some(r=>r.id===uploadChoice)
 const selectUpload=uploadShortcut&&!selected&&!loading&&!error&&activeRows.length>1
 const assignedFeedbackRows=role==='teacher'?rows:rows.filter(row=>row.supervisor_id===uid)
 const targetFeedback=feedbackAssignment?assignedFeedbackRows.find(row=>row.id===feedbackAssignment)?.id:
  assignedFeedbackRows.length===1?assignedFeedbackRows[0].id:undefined
 useEffect(()=>{
  if(loading||shortcut==='assignments')return
  const target=shortcut==='messages'?targetFeedback:role==='teacher'?onlyOpenId:undefined
  if(target)setSelected(current=>current||target)
  else if(shortcut==='messages'&&!selected)shortcutTo('list')
  else if(uploadShortcut&&!selected&&activeRows.length>1)shortcutTo('choose-upload')
 },[role,shortcut,loading,onlyOpenId,targetFeedback,selected,uploadShortcut,activeRows.length])
 const selectedRow=rows.find(row=>row.id===selected)
 const selectedCycle=cycles.find(c=>c.id===selectedRow?.cycle_id)
 const activeWork=selectedCycle?.status==='active'&&['assigned','in_progress'].includes(selectedRow?.status??'')
 const assignedReviewer=(role==='director'||role==='supervisor')&&selectedRow?.supervisor_id===uid
 const canSubmit=role==='teacher'&&activeWork
 useEffect(()=>{if(!selected||shortcut==='assignments'||(role!=='teacher'&&shortcut!=='messages'))return
  const x=requestAnimationFrame(()=>{
   const target=uploadShortcut?(canSubmit?'attach':'evidence'):shortcut
   shortcutTo(target)
   if(target==='attach')document.getElementById(shortcut==='attach-plan'?'evidence-pdf':'evidence-url')?.focus({preventScroll:true})
  })
  return()=>cancelAnimationFrame(x)
 },[selected,shortcut,role,canSubmit,uploadShortcut])
 const [readiness,setReadiness]=useState<{id:string;value:Readiness|null}|null>(null)
 const [readinessRevision,setReadinessRevision]=useState(0)
 const [handoff,setHandoff]=useState('')
 useEffect(()=>{
  if(!selected||!assignedReviewer)return
  let live=true
  Promise.all([
   supabase.from('lesson_plans').select('id').eq('assignment_id',selected).eq('status','submitted').limit(1),
   supabase.from('teaching_videos').select('id').eq('assignment_id',selected).eq('status','submitted').limit(1),
   supabase.from('reflections').select('id').eq('assignment_id',selected).eq('status','submitted').limit(1),
   supabase.from('assessments').select('id').eq('assignment_id',selected).eq('assessor_id',uid).eq('status','published').limit(1),
  ]).then(([plan,video,reflection,assessment])=>{
   if(live)setReadiness({id:selected,value:[plan,video,reflection,assessment].some(r=>r.error)?null:{plan:!!plan.data?.length,video:!!video.data?.length,reflection:!!reflection.data?.length,assessment:!!assessment.data?.length}})
  }).catch(()=>{if(live)setReadiness({id:selected,value:null})})
  return()=>{live=false}
 },[selected,assignedReviewer,refresh,readinessRevision,uid])
 const checklist=readiness?.id===selected?readiness.value:null
 const ready=Boolean(checklist&&readyLabels.every(([key])=>checklist[key]))
 const canComplete=pilotEnabled&&selectedCycle?.status==='active'&&selectedRow?.supervisor_id===uid&&(role==='supervisor'||role==='director')&&['assigned','in_progress'].includes(selectedRow.status)
 async function complete(){
  if(!canComplete||!ready||handoff!==selected||busy||!selected||!window.confirm('ยืนยันว่าการนิเทศครูคนนี้เสร็จแล้ว? เมื่อยืนยัน จะส่งข้อความหรืออัปเดตแผนพัฒนาในงานนี้ไม่ได้ แม้รอบนิเทศยังเปิดอยู่'))return
  setBusy(true);setError('');setNotice('')
  try{
   const r=await supabase.rpc('complete_supervision_assignment',{p_assignment_id:selected})
   if(r.error?.code==='23514'){setError('ยังยืนยันไม่ได้ ตรวจว่าครูส่งแผนการสอน คลิป และบันทึกสะท้อนคิดแล้ว และผู้นิเทศเผยแพร่ผลประเมินแล้ว');return}
   if(r.error||!r.data)throw Error('completion')
   setRows(old=>old.map(row=>row.id===selected?{...row,status:'completed'}:row));setHandoff('')
   setNotice('ยืนยันนิเทศเสร็จแล้ว');setRefresh(x=>x+1)
  }catch{setError('ยืนยันไม่สำเร็จ กรุณาอัปเดตสถานะงานและตรวจสอบสิทธิ์')}finally{setBusy(false)}
 }
 const workRole=role==='director'&&rows.some(row=>row.id===selected&&row.supervisor_id===uid)?'supervisor':role
 return <section className="mt-5 space-y-4">{role==='director'&&<PlanningPanel pilotEnabled={pilotEnabled} refresh={refresh} onChange={()=>setRefresh(x=>x+1)}/>}<div id="work-list" className="flex scroll-mt-4 items-center justify-between gap-3"><h2 className="font-bold">{role==='teacher'?'งานนิเทศของฉัน':'รายการตามสิทธิ์ของคุณ'}</h2><button className="secondary" disabled={loading||busy} onClick={()=>setRefresh(x=>x+1)}>รีเฟรช</button></div>{role==='teacher'&&<section className="metric" aria-label="ข้อมูลผู้รับการนิเทศ"><h3 className="font-semibold">ข้อมูลผู้รับการนิเทศ</h3><dl className="grid gap-2 sm:grid-cols-2"><div><dt className="text-sm text-slate-600">ชื่อผู้รับการนิเทศ</dt><dd className="break-words">{person.name}</dd></div><div><dt className="text-sm text-slate-600">โรงเรียน</dt><dd className="break-words">{person.school}</dd></div>{selectedCycle&&<><div><dt className="text-sm text-slate-600">รอบนิเทศ</dt><dd>{selectedCycle.title}</dd></div><div><dt className="text-sm text-slate-600">ช่วงดำเนินการ</dt><dd>{selectedCycle.starts_on} ถึง {selectedCycle.ends_on}</dd></div></>}</dl></section>}{loading&&<p role="status">กำลังโหลด…</p>}{error&&<p className="error" role="alert">{error}</p>}{notice&&<p role="status" className="notice">{notice}</p>}
 <>{!loading&&!rows.length&&!error&&<article className="metric"><p>ยังไม่มีงานนิเทศที่เข้าถึงได้</p>{role==='teacher'&&<p className="text-sm text-slate-600">ยังส่ง PDF แนบลิงก์ หรือพิมพ์ตอบไม่ได้ ให้ ผอ. ตรวจว่ามอบหมายงานให้บัญชีครูนี้แล้วและเปิดรอบนิเทศ</p>}</article>}{selectUpload&&<section id="work-choose-upload" aria-label="เลือกรอบก่อนแนบหลักฐาน" className="metric scroll-mt-4">
 <h3 className="font-bold">เลือกรอบก่อนแนบหลักฐาน</h3>
 <p className="text-sm text-slate-600">บัญชีนี้มีหลายรอบที่เปิดรับหลักฐาน เลือกรอบที่ต้องการส่ง ระบบจะไม่เลือกรอบให้เอง</p>
 <label htmlFor="upload-round">รอบที่เปิดรับหลักฐาน</label>
 <select id="upload-round" className="field" value={uploadChoice} onChange={e=>setUploadChoice(e.target.value)}>
  <option value="">เลือกรอบนิเทศ</option>
  {activeRows.map(row=>{const c=cycles.find(x=>x.id===row.cycle_id);return <option key={row.id} value={row.id}>{c?.title} ({c?.starts_on} ถึง {c?.ends_on})</option>})}
 </select>
 <button type="button" className="primary" disabled={!activeChoice} onClick={()=>setSelected(uploadChoice)}>{shortcut==='video'?'ไปที่ช่องแนบลิงก์':'ไปที่ช่องแนบไฟล์ PDF'}</button>
 </section>}
 {role==='teacher'&&!loading&&!error&&rows.length>0&&!selectedRow&&!selectUpload&&<p className="text-sm text-slate-600">{activeRows.length?'เลือกรอบนิเทศที่เปิดอยู่เพื่อส่งหลักฐานหรือพิมพ์ตอบ':'ยังไม่มีงานที่เปิดให้ส่งหลักฐาน เลือกรายการเพื่อดูงานเดิมได้'}</p>}{(!selectUpload?rows:[]).map(r=>{const c=cycles.find(x=>x.id===r.cycle_id);return <button type="button" className={'work-card '+(selected===r.id?'work-selected':'')} key={r.id} onClick={()=>{if(r.id!==selected)setReadiness(null);setSelected(r.id);setHandoff('');setNotice('');setError('')}}><strong>{c?.title||'รอบการนิเทศ'}</strong>{role!=='teacher'&&r.teacher?.display_name&&<span className="break-words text-sm">ครูผู้รับการนิเทศ: {r.teacher.display_name}</span>}<span className="text-sm">{statuses[r.status]||r.status}</span><span className="text-xs text-slate-500">{c?c.starts_on+' – '+c.ends_on:''}{role==='teacher'&&c?.status==='active'&&['assigned','in_progress'].includes(r.status)?' · เปิดรับหลักฐาน':''}</span></button>})}
 {shortcut==='messages'&&!selectedRow&&!loading&&!error&&<p className="text-sm text-slate-600">{assignedFeedbackRows.length?'เลือกงานนิเทศของครูเพื่อเปิดข้อเสนอแนะและการตอบกลับ':'ยังไม่มีงานนิเทศที่มอบหมายให้คุณส่งหรือรับข้อเสนอแนะ'}</p>}
 {selectedRow&&<article className="metric">
 <h3 className="font-bold">{selectedCycle?.title||'รายละเอียดงานนิเทศ'}</h3>
 {role==='teacher'&&<>
 <nav aria-label="หัวข้องานนิเทศ" className="flex flex-wrap gap-2">{[['evidence','แผน PDF และคลิป'],['reflections','บันทึกสะท้อนคิด'],['messages','ข้อเสนอแนะและตอบกลับ'],['results','ผลประเมิน'],['development','แผนพัฒนา']].map(([id,label])=><button key={id} type="button" className="secondary" onClick={()=>document.getElementById('work-'+id)?.scrollIntoView({block:'start'})}>{label}</button>)}</nav>
 {!canSubmit&&<p className="text-sm text-slate-600">หากรอบยังไม่เปิดหรือจบแล้ว สามารถอ่านข้อมูลที่มีได้ แต่ส่งหลักฐานใหม่ไม่ได้</p>}
 </>}
 {assignedReviewer&&<section aria-label="ขั้นตอนของผู้นิเทศ" className="space-y-3 rounded-xl bg-slate-50 p-3">
 <h4 className="font-semibold">ขั้นตอนของผู้นิเทศ</h4>
 {selectedRow.teacher?.display_name&&<p className="break-words text-sm">ครูผู้รับการนิเทศ: {selectedRow.teacher.display_name}</p>}
 <nav aria-label="ทางลัดสำหรับผู้นิเทศ" className="flex flex-wrap gap-2">{[['evidence','เปิดหลักฐานของครู'],['reflections','อ่านบันทึกสะท้อนคิด'],['messages','สะท้อนผลและให้ข้อเสนอแนะ'],['results','ประเมินและเผยแพร่ผล'],['development','กำหนดแผนพัฒนา'],...(canComplete?[['completion','ยืนยันการนิเทศรายครู']]:[])].map(([id,label])=><button key={id} type="button" className="secondary" onClick={()=>shortcutTo(id)}>{label}</button>)}</nav>
 {checklist?<ul className="grid gap-2 text-sm sm:grid-cols-2">{readyLabels.map(([key,label])=><li key={key}>{label}: <strong>{checklist[key]?(key==='assessment'?'ใช่':'ส่งแล้ว'):(key==='assessment'?'ยังไม่เผยแพร่':'ยังไม่ส่ง')}</strong></li>)}</ul>:<p className="text-sm" role="status">{readiness?.id===selected?'ตรวจสถานะหลักฐานไม่ได้ กรุณากดรีเฟรช':'กำลังตรวจสถานะหลักฐานและผลประเมิน…'}</p>}
 <p className="text-sm text-slate-600">ถ้าหลักฐานไม่พอ ให้ระบุสิ่งที่ต้องการเพิ่มในช่องสนทนา เมื่อเผยแพร่ผลแล้วให้ครูอ่านและมีโอกาสตอบกลับก่อนยืนยันนิเทศเสร็จ</p>
 </section>}
 <div id="work-evidence" className="scroll-mt-4"><EvidencePanel key={selected} assignmentId={selected} cycleTitle={selectedCycle?.title} role={workRole} refresh={refresh} writable={activeWork&&(canSubmit||assignedReviewer)} initialKind={shortcut==='video'?'video':'plan'}/></div>
 <div id="work-reflections" className="scroll-mt-4 space-y-2">
 <ReflectionPanel key={selected+"-reflection"} assignmentId={selected} role={workRole} refresh={refresh} writable={canSubmit}/>
 {assignedReviewer&&<button type="button" className="secondary" onClick={()=>shortcutTo('messages')}>{activeWork?'สะท้อนผลกลับถึงครู':'อ่านข้อเสนอแนะย้อนหลัง'}</button>}</div>
 <div id="work-messages" className="scroll-mt-4"><ConversationPanel key={selected+"-conversation"} assignmentId={selected} role={workRole} writable={activeWork&&(canSubmit||assignedReviewer)}/></div>
 <div id="work-results" className="scroll-mt-4"><AssessmentPanel key={selected+"-assessment"} assignmentId={selected} role={workRole} writable={activeWork&&assignedReviewer} onPublished={()=>setReadinessRevision(x=>x+1)}/></div>
 <div id="work-development" className="scroll-mt-4"><DevelopmentPanel key={selected+"-development"} assignmentId={selected} role={workRole} writable={activeWork&&(canSubmit||assignedReviewer)}/></div>
 {canComplete&&<section id="work-completion" className="scroll-mt-4 space-y-2 border-t border-slate-200 pt-4"><h3 className="font-bold">ยืนยันการนิเทศรายครู</h3><p className="text-sm text-slate-600">เมื่อยืนยันแล้วจะอ่านย้อนหลังได้ แต่ส่งข้อความหรืออัปเดตแผนพัฒนาในงานนี้ไม่ได้ หากจะติดตามภายหลัง ให้ตกลงเป้าหมายและวันติดตามก่อน โดยไม่ต้องกดว่าเป้าหมายสำเร็จ</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={!ready||busy||loading} checked={handoff===selected&&ready} onChange={e=>setHandoff(e.target.checked?selected:'')}/>ให้ครูมีโอกาสอ่านผลและตอบกลับแล้ว (ไม่บังคับให้ครูตอบ)</label><button type="button" className="primary" disabled={busy||loading||!ready||handoff!==selected} onClick={()=>void complete()}>ยืนยันนิเทศเสร็จ</button></section>}{selectedRow?.status==='completed'&&<p className="notice">นิเทศเสร็จแล้ว อ่านผลย้อนหลังได้</p>}</article>}</>
 </section>
}
