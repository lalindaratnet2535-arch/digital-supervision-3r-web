import {useEffect,useRef,useState,type FormEvent} from 'react'
import {supabase} from './lib/supabase'
import type {Role} from './roles'
import {VideoFeedback} from './VideoFeedback'
import {PdfViewer} from './PdfViewer'
import {PrivatePdfPreview} from './PrivatePdfPreview'
import {normalizeEvidenceUrl,type EvidenceKind as Kind} from './evidenceLinks'
import {pdfUploadBody,validPdf} from './privatePdf'
type Evidence={id:string;title:string;status:string;object_path:string;external_url:string|null;kind:Kind;duration_seconds?:number;notes?:string}
const rules={plan:{table:'lesson_plans',bucket:'lesson-plans',ext:'.pdf',label:'PDF จาก Google Drive'},video:{table:'teaching_videos',bucket:'teaching-videos',ext:'.mp4',label:'YouTube'}} as const
export function EvidenceItem({item,role,writable,onChange,refresh,summary=false,justSaved=false}:{item:Evidence;role:Role;writable:boolean;onChange:(submitted?:boolean)=>void;refresh:number;summary?:boolean;justSaved?:boolean}){
 const r=rules[item.kind],canWrite=writable&&role==='teacher'&&item.status==='draft'
 const privatePdf=item.kind==='plan'&&!item.external_url
 const [link,setLink]=useState(item.external_url||''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false),[confirmed,setConfirmed]=useState(false)
 const [file,setFile]=useState<File|null>(null)
 const [pdfState,setPdfState]=useState<'checking'|'attached'|'missing'|'unavailable'>('checking')
 const safe=item.external_url?normalizeEvidenceUrl(item.external_url,item.kind):null
 useEffect(()=>{setLink(item.external_url||'');setConfirmed(false)},[item.external_url])
 useEffect(()=>{
  if(!privatePdf)return
  if(justSaved){setPdfState('attached');return}
  let live=true
  setPdfState('checking')
  supabase.storage.from('lesson-plans').exists(item.object_path).then(({data})=>{
   if(live)setPdfState(data?'attached':'missing')
  }).catch(()=>{if(live)setPdfState('unavailable')})
  return()=>{live=false}
 },[privatePdf,item.object_path,item.status,refresh,justSaved])
 async function save(e:FormEvent){e.preventDefault();if(!canWrite||busy)return;setError(false);setMessage('');const url=normalizeEvidenceUrl(link,item.kind);if(!url){setError(true);setMessage('กรุณาใช้ลิงก์ HTTPS จาก '+r.label+' ที่ถูกต้อง');return}setBusy(true);try{const result=await supabase.from(r.table).update({external_url:url}).eq('id',item.id).eq('status','draft').select('id').single();if(result.error||!result.data)throw Error('save');setMessage('บันทึกลิงก์ฉบับร่างแล้ว');onChange()}catch{setError(true);setMessage('บันทึกไม่สำเร็จ ตรวจสอบสิทธิ์และสถานะรอบนิเทศ')}finally{setBusy(false)}}
 async function submit(){if(!canWrite||busy||!safe||!confirmed||normalizeEvidenceUrl(link,item.kind)!==safe)return;setBusy(true);setError(false);setMessage('');try{const result=await supabase.from(r.table).update({status:'submitted',external_share_confirmed:true}).eq('id',item.id).eq('status','draft').eq('external_url',safe).select('id').single();if(result.error||!result.data)throw Error('submit');setMessage('ส่งหลักฐานให้ผู้นิเทศแล้ว');setConfirmed(false);onChange(true)}catch{setError(true);setMessage('ส่งไม่สำเร็จ กรุณาตรวจสอบสิทธิ์และสถานะรอบนิเทศ')}finally{setBusy(false)}}
 async function attach(e:FormEvent){
  e.preventDefault();if(!canWrite||!privatePdf||!file||busy)return
  setBusy(true);setError(false);setMessage('')
  try{if(!await validPdf(file))throw Error('format');const r=await supabase.storage.from('lesson-plans').upload(item.object_path,pdfUploadBody(file),{contentType:'application/pdf',upsert:false});if(r.error)throw Error('upload');setFile(null);setPdfState('attached');setMessage('แนบ PDF แล้ว กรุณาตรวจและกดยืนยันส่ง')}
  catch(e){setError(true);setMessage(e instanceof Error&&e.message==='format'?'กรุณาเลือกไฟล์ PDF ไม่เกิน 10 MB':'แนบไม่สำเร็จ ถ้าเคยแนบแล้วให้ดาวน์โหลดไฟล์เดิมเพื่อตรวจสอบ')}
  finally{setBusy(false)}
 }
 async function sendPdf(){
  if(!canWrite||!privatePdf||!confirmed||busy||pdfState==='missing'||pdfState==='checking')return
  setBusy(true);setError(false);setMessage('')
  try{const r=await supabase.rpc('submit_lesson_plan_pdf',{p_plan_id:item.id});if(r.error||r.data!==item.id)throw Error('submit');setMessage('ส่งหลักฐานให้ผู้นิเทศแล้ว');setConfirmed(false);onChange(true)}
  catch{setError(true);setMessage('ส่ง PDF ไม่สำเร็จ ตรวจว่าแนบไฟล์แล้วและรอบยังเปิดอยู่')}
  finally{setBusy(false)}
 }
 async function legacyDownload(){if(busy)return;setBusy(true);setError(false);setMessage('');try{const result=await supabase.storage.from(r.bucket).download(item.object_path);if(result.error||!result.data)throw Error('download');const href=URL.createObjectURL(result.data);const a=document.createElement('a');a.href=href;a.download='evidence-'+item.id+r.ext;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000)}catch{setError(true);setMessage('ไม่มีไฟล์เดิมหรือไม่สามารถเข้าถึงได้')}finally{setBusy(false)}}
 return <article id={'evidence-item-'+item.id} tabIndex={-1} className="rounded-xl border border-slate-200 p-4 space-y-3 min-w-0 scroll-mt-4"><p className="font-semibold break-words">{item.title}</p><p className="text-sm text-slate-500">{item.status==='submitted'?'ส่งแล้ว':'ฉบับร่าง'} · {privatePdf?'PDF แนบโดยตรง':r.label}</p>{item.notes&&<p className="text-sm whitespace-pre-wrap break-words">{item.notes}</p>}{safe?(item.kind==='plan'?<PdfViewer key={safe} url={safe} title={item.title}/>:<a className="secondary block text-center" href={safe} target="_blank" rel="noopener noreferrer">เปิดวิดีโอใน YouTube</a>):privatePdf?<div className="space-y-2">
 <p className="text-sm" role="status">{pdfState==='attached'?'แนบไฟล์ PDF แล้ว':pdfState==='checking'?'กำลังตรวจไฟล์ PDF…':pdfState==='missing'?'ยังไม่มีไฟล์ PDF ที่เปิดได้':'ตรวจไฟล์ PDF ไม่สำเร็จ กรุณากดรีเฟรช'}</p>
 {(pdfState==='attached'||pdfState==='unavailable'||item.status==='submitted')&&<><PrivatePdfPreview key={item.object_path} path={item.object_path} title={item.title}/><button type="button" className="secondary" onClick={()=>void legacyDownload()} disabled={busy}>ดาวน์โหลดแผน PDF</button></>}
 </div>:<button type="button" className="secondary w-full" onClick={()=>void legacyDownload()} disabled={busy}>ตรวจสอบไฟล์เดิม (ถ้ามี)</button>}
 {safe&&<p className="text-sm break-all text-slate-600">{safe}</p>}
 {role==='teacher'&&item.status==='draft'&&privatePdf&&pdfState==='attached'&&<p className="notice" role="status">บันทึกแผน PDF แล้ว เปิดดูได้เลย (ยังไม่ได้ส่งให้ผู้นิเทศ)</p>}
 {role==='teacher'&&item.status==='draft'&&<p className="text-sm text-slate-600">ฉบับร่างนี้เห็นเฉพาะครู ผู้นิเทศจะเห็นเมื่อกดยืนยันส่งแล้ว</p>}
 {canWrite&&privatePdf&&<>{(pdfState==='missing'||pdfState==='unavailable')&&<form className="space-y-2" onSubmit={e=>void attach(e)}><label htmlFor={'pdf-'+item.id}>แนบไฟล์ PDF</label><input className="field" id={'pdf-'+item.id} type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]??null)} disabled={busy}/><button className="secondary" disabled={busy||!file}>อัปโหลด PDF</button></form>}<div className="space-y-2"><label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>ยืนยันว่าไฟล์นี้ได้รับอนุญาตและไม่เปิดเผยข้อมูลนักเรียนโดยไม่จำเป็น</label><button type="button" className="primary" disabled={busy||!confirmed||pdfState==='checking'||pdfState==='missing'} onClick={()=>void sendPdf()}>ยืนยันส่ง PDF</button><p className="text-xs text-slate-500">เก็บในพื้นที่ส่วนตัวของระบบ หลังส่งแล้วแก้ไฟล์ในรายการนี้ไม่ได้</p></div></>}
 {canWrite&&!privatePdf&&<form className="space-y-3" onSubmit={e=>void save(e)}><label className="block text-sm font-medium" htmlFor={'link-'+item.id}>ลิงก์ {r.label}</label><input className="field" id={'link-'+item.id} type="url" inputMode="url" required maxLength={2000} value={link} onChange={e=>setLink(e.target.value)} disabled={busy}/><button className="primary w-full" disabled={busy||!link.trim()}>บันทึกลิงก์ฉบับร่าง</button></form>}{canWrite&&safe&&<div className="space-y-3 border-t border-slate-200 pt-3"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/><span>ยืนยันว่าเป็น{item.kind==='plan'?'ไฟล์ PDF':'คลิปการสอน'}ที่ได้รับอนุญาตให้ใช้ ตั้งค่าการแชร์เฉพาะผู้มีสิทธิ์แล้ว และตรวจสอบข้อมูลส่วนบุคคลเรียบร้อย (รุ่นทดสอบใช้ข้อมูลจำลองเท่านั้น)</span></label><button type="button" className="primary w-full" disabled={busy||!confirmed||normalizeEvidenceUrl(link,item.kind)!==safe} onClick={()=>void submit()}>ยืนยันส่งหลักฐานให้ผู้นิเทศ</button><p className="text-xs text-slate-500">หลังส่งจะแก้ไขลิงก์ไม่ได้ ระบบไม่ได้ตรวจสอบสิทธิ์แชร์หรือเนื้อหาแทนเจ้าของไฟล์</p></div>}{message&&<p className={error?'error':'notice'} role={error?'alert':'status'}>{message}</p>}{!summary&&item.kind==='video'&&item.status==='submitted'&&safe&&typeof item.duration_seconds==='number'&&<VideoFeedback key={item.id} id={item.id} url={safe} duration={item.duration_seconds} role={role} writable={writable}/>}</article>
}
export function EvidencePanel({assignmentId,cycleTitle,role,refresh,writable,initialKind='plan'}:{assignmentId:string;cycleTitle?:string;role:Role;refresh:number;writable:boolean;initialKind?:Kind}){
 const [items,setItems]=useState<Evidence[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[kind,setKind]=useState<Kind>(initialKind),[planMethod,setPlanMethod]=useState<'file'|'link'>('file'),[planNotes,setPlanNotes]=useState(''),[file,setFile]=useState<File|null>(null),[title,setTitle]=useState(''),[link,setLink]=useState(''),[duration,setDuration]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0)
 const [loadError,setLoadError]=useState('')
 const [uploadStep,setUploadStep]=useState('')
 const [shareConfirmed,setShareConfirmed]=useState(false)
 const [savedPdfId,setSavedPdfId]=useState('')
 const [retryPdf,setRetryPdf]=useState<Evidence|null>(null)
 const fileInput=useRef<HTMLInputElement>(null)
 const pendingFocus=useRef('')
 useEffect(()=>{
  if(loading||!pendingFocus.current||!items.some(item=>item.id===pendingFocus.current))return
  const card=document.getElementById('evidence-item-'+pendingFocus.current)
  pendingFocus.current=''
  card?.focus({preventScroll:true})
  card?.scrollIntoView({block:'start'})
 },[items,loading])
 useEffect(()=>{
  let live=true,fetching=false
  const reviewer=role==='director'||role==='supervisor'
  async function load(foreground=false){
   if(fetching)return
   fetching=true
   if(foreground&&live){setLoading(true);setLoadError('')}
   try{
    let plans=supabase.from('lesson_plans').select('id,title,status,object_path,external_url,notes').eq('assignment_id',assignmentId)
    let videos=supabase.from('teaching_videos').select('id,title,status,object_path,external_url,duration_seconds').eq('assignment_id',assignmentId)
    if(reviewer){plans=plans.eq('status','submitted');videos=videos.eq('status','submitted')}
    const [p,v]=await Promise.all([plans,videos])
    if(p.error||v.error)throw Error('load')
    if(live){setItems([...(p.data||[]).map(x=>({...x,kind:'plan' as const})),...(v.data||[]).map(x=>({...x,kind:'video' as const}))]);setLoadError('')}
   }catch{if(live&&foreground)setLoadError('โหลดรายการหลักฐานไม่สำเร็จ กรุณาลองโหลดอีกครั้ง')}
   finally{fetching=false;if(live&&foreground)setLoading(false)}
  }
  void load(true)
  const check=()=>{if(document.visibilityState==='visible')void load()}
  const timer=reviewer?window.setInterval(check,10000):undefined
  if(reviewer)document.addEventListener('visibilitychange',check)
  return()=>{live=false;window.clearInterval(timer);if(reviewer)document.removeEventListener('visibilitychange',check)}
 },[assignmentId,refresh,revision,role])
 const fileMode=kind==='plan'&&planMethod==='file'
 const plans=items.filter(item=>item.kind==='plan'),videos=items.filter(item=>item.kind==='video')
 function goToPdf(){
  if(!fileMode){setKind('plan');setPlanMethod('file');setLink('');setDuration('');setShareConfirmed(false)}
  document.getElementById('work-attach')?.scrollIntoView({block:'start'})
  requestAnimationFrame(()=>document.getElementById('evidence-pdf')?.focus({preventScroll:true}))
 }
 function renderItem(item:Evidence){return <EvidenceItem key={item.kind+item.id} item={item} role={role} writable={writable} refresh={refresh+revision} onChange={submitted=>{if(submitted)setItems(old=>old.map(row=>row.id===item.id?{...row,status:'submitted'}:row));setRevision(x=>x+1)}} justSaved={savedPdfId===item.id}/>}

 async function savePdfDraft(sendToReviewer=false){
  if(!writable||role!=='teacher'||!file||busy||(sendToReviewer&&!shareConfirmed))return
  setBusy(true);setError('');setNotice('');setUploadStep('กำลังตรวจไฟล์ PDF…')
  let draft=retryPdf
  try{
   if(!await validPdf(file)){setError('เลือกไฟล์ PDF ที่เปิดอ่านได้และมีขนาดไม่เกิน 10 MB');return}
   if(!draft){
    setUploadStep('กำลังบันทึกรายการแผน…')
    const r=await supabase.from('lesson_plans').insert({assignment_id:assignmentId,title:title.trim()||'แผนการจัดการเรียนรู้',notes:planNotes.trim(),external_url:null})
     .select('id,title,status,notes,object_path,external_url').single()
    if(r.error||!r.data)throw Error('create')
    draft={...r.data,kind:'plan'}
    setRetryPdf(draft)
   }
   setUploadStep('กำลังบันทึกไฟล์ PDF…')
   const bucket=supabase.storage.from('lesson-plans')
   const upload=await bucket.upload(draft.object_path,pdfUploadBody(file),{contentType:'application/pdf',upsert:false})
   // If a previous attempt timed out after writing the same immutable object, recover the draft.
   if(upload.error&&(!retryPdf||!(await bucket.exists(draft.object_path)).data))throw Error('upload')
   let saved=draft
   let sendFailed=false
   if(sendToReviewer){
    setUploadStep('กำลังส่ง PDF ให้ผู้นิเทศ…')
    try{
     const sent=await supabase.rpc('submit_lesson_plan_pdf',{p_plan_id:draft.id})
     if(sent.error||sent.data!==draft.id)throw Error('submit')
     saved={...draft,status:'submitted'}
    }catch{sendFailed=true}
   }
   setSavedPdfId(saved.id)
   pendingFocus.current=saved.id
   setItems(old=>[saved,...old.filter(item=>item.id!==saved.id)])
   setTitle('');setPlanNotes('');setFile(null);setRetryPdf(null);setShareConfirmed(false)
   if(fileInput.current)fileInput.current.value=''
   if(sendFailed){
    setNotice('บันทึกไฟล์แล้ว แต่ยังยืนยันการส่งไม่ได้ ให้โหลดหลักฐานอีกครั้งและกดยืนยันส่งจากรายการเดิม ไม่ต้องแนบใหม่')
    setRevision(x=>x+1)
   }else setNotice(sendToReviewer?'ส่งแผน PDF ให้ผู้นิเทศที่ได้รับมอบหมายแล้ว':'บันทึกไฟล์เป็นฉบับร่างแล้ว')
  }catch{
   if(draft){
    const existing=draft
    setItems(old=>old.some(item=>item.id===existing.id)?old:[existing,...old])
    setError('สร้างฉบับร่างแล้ว แต่ยังบันทึกไฟล์ไม่ได้ กดบันทึกแผน PDF อีกครั้งเพื่อใช้รายการเดิม')
   }else setError('ยังบันทึกแผนไม่ได้ ตรวจว่ารอบยังเปิดอยู่แล้วลองใหม่ ไฟล์ยังไม่ถูกส่ง')
  }finally{setBusy(false);setUploadStep('')}
 }
 async function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!writable||role!=='teacher'||busy)return
  if(fileMode){await savePdfDraft();return}
  if(!shareConfirmed)return
  setError('');setNotice('')
  const url=normalizeEvidenceUrl(link,kind),seconds=Number(duration)
  if(!url||!title.trim()||(kind==='video'&&(!Number.isInteger(seconds)||seconds<1||seconds>86400))){
   setError('กรุณากรอกชื่อ ลิงก์ และความยาววิดีโอให้ถูกต้อง');return
  }
  setBusy(true)
  let draftId=''
  try{
   const data={assignment_id:assignmentId,title:title.trim(),external_url:url}
   const r=kind==='plan'?await supabase.from('lesson_plans').insert({...data,notes:planNotes.trim()}).select('id').single():await supabase.from('teaching_videos').insert({...data,duration_seconds:seconds}).select('id').single()
   if(r.error||!r.data)throw Error('create')
   draftId=r.data.id
   pendingFocus.current=draftId
   setTitle('');setLink('');setDuration('');setPlanNotes('');setShareConfirmed(false)
   const sent=await supabase.from(rules[kind].table).update({status:'submitted',external_share_confirmed:true}).eq('id',draftId).eq('status','draft').eq('external_url',url).select('id').single()
   if(sent.error||!sent.data)throw Error('send')
   setRevision(x=>x+1)
   setNotice('ส่งหลักฐานให้ผู้นิเทศแล้ว')
  }catch{
   if(draftId){setRevision(x=>x+1);setError('ยังยืนยันการส่งไม่ได้ ตรวจสถานะในการ์ดหลักฐานก่อนลองใหม่')}
   else setError('บันทึกไม่สำเร็จ ตรวจสอบสิทธิ์และสถานะรอบนิเทศ')
  }finally{setBusy(false)}
 }
 return <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">ไฟล์แผนและลิงก์ที่แนบในงานนี้</h3><button type="button" className="secondary" disabled={busy||loading} onClick={()=>setRevision(x=>x+1)}>โหลดหลักฐานอีกครั้ง</button></div><p className="text-sm text-slate-600">แนบแผน PDF โดยตรงได้ไม่เกิน 10 MB หรือใช้ลิงก์ Google Drive แบบจำกัดสิทธิ์ ส่วนคลิปให้วางลิงก์ YouTube แบบส่วนตัวที่แชร์กับผู้มีสิทธิ์ ระบบไม่เปลี่ยนสิทธิ์แชร์บน Google Drive หรือ YouTube</p>{notice&&<p role="status" className="notice">{notice}</p>}{loading&&<p role="status">กำลังโหลดหลักฐาน…</p>}{loadError&&<p role="alert" className="error">{loadError}</p>}{((!loading&&!loadError)||items.length>0)&&<>
  <section className="grid gap-3" aria-label="แผนการจัดการเรียนรู้ PDF">
   <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">แผนการจัดการเรียนรู้ PDF</h4>
    {writable&&role==='teacher'&&<button type="button" className="secondary" onClick={goToPdf} disabled={busy}>ไปที่ช่องแนบแผน PDF</button>}
   </div>
   {plans.length?plans.map(renderItem):<p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{writable&&role==='teacher'?'ยังไม่มีแผน PDF ในงานนี้ เลือกไฟล์แล้วกด «บันทึกแผน PDF»':'ยังไม่มีแผน PDF ที่ครูส่งในงานนี้'}</p>}
  </section>
  <section className="grid gap-3" aria-label="คลิปการสอน">
   <h4 className="font-semibold">คลิปการสอน</h4>
   {videos.length?videos.map(renderItem):<p className="text-sm text-slate-600">ยังไม่มีคลิปการสอนในงานนี้</p>}
  </section>
 </>}
 {writable&&role==='teacher'&&<form id="work-attach" className="metric scroll-mt-4" onSubmit={e=>void create(e)}>
  <h4 className="font-semibold">{fileMode?'แนบและบันทึกแผน PDF':'แนบและส่งหลักฐาน'}</h4>
  {cycleTitle&&<p className="notice">ส่งหลักฐานเข้า: <strong>{cycleTitle}</strong></p>}
  {error&&<p role="alert" className="error">{error}</p>}
  <fieldset disabled={busy} className="grid min-w-0 gap-3">
   <label htmlFor="evidence-kind">ประเภทหลักฐาน</label>
   <select id="evidence-kind" className="field" value={kind} onChange={e=>{setShareConfirmed(false);setKind(e.target.value as Kind);setLink('');setDuration('');setFile(null);setRetryPdf(null);setError('')}}>
    <option value="plan">แผนการจัดการเรียนรู้ (PDF)</option><option value="video">คลิปการสอน (YouTube)</option>
   </select>
   {kind==='plan'&&<>
    <label htmlFor="plan-method">วิธีแนบแผน</label>
    <select className="field" id="plan-method" value={planMethod} onChange={e=>{setShareConfirmed(false);setPlanMethod(e.target.value as 'file'|'link');setFile(null);setRetryPdf(null);setLink('');setError('')}}>
     <option value="file">แนบไฟล์ PDF โดยตรง</option><option value="link">ใช้ลิงก์ PDF จาก Google Drive</option>
    </select>
   </>}
   {fileMode?<div className="rounded-xl border border-slate-300 p-3 space-y-2">
    <label htmlFor="evidence-pdf" className="font-semibold">เลือกไฟล์ PDF (ไม่เกิน 10 MB)</label>
    <input id="evidence-pdf" ref={fileInput} className="field" type="file" required accept="application/pdf,.pdf" onChange={e=>{setFile(e.target.files?.[0]??null);setRetryPdf(null);setShareConfirmed(false);setError('')}}/>
    <p role="status" className="text-sm text-slate-600 break-words">{file?'เลือกไฟล์แล้ว: '+file.name+' · ยังไม่ได้บันทึก':'ยังไม่ได้เลือกไฟล์ PDF'}</p>
   </div>:<>
    <label htmlFor="evidence-url">ลิงก์ {rules[kind].label}</label>
    <input id="evidence-url" className="field" type="url" inputMode="url" required maxLength={2000} value={link} onChange={e=>setLink(e.target.value)}/>
   </>}
   <label htmlFor="evidence-title">{fileMode?'ชื่อแผน (ไม่บังคับ)':'ชื่อหลักฐาน'}</label>
   <input id="evidence-title" className="field" required={!fileMode} placeholder={fileMode?'หากเว้นว่าง ระบบใช้ชื่อแผนการจัดการเรียนรู้':undefined} maxLength={200} value={title} onChange={e=>setTitle(e.target.value)} disabled={Boolean(retryPdf)}/>
   {kind==='plan'&&<><label htmlFor="plan-notes">รายละเอียดแผน เช่น ชั้นเรียน สาระ หรือจุดประสงค์</label>
    <textarea className="field" id="plan-notes" rows={3} maxLength={10000} value={planNotes} onChange={e=>setPlanNotes(e.target.value)} disabled={Boolean(retryPdf)}/></>}
   {kind==='video'&&<><label htmlFor="video-seconds">ความยาวคลิป (วินาที)</label>
    <input id="video-seconds" className="field" type="number" min={1} max={86400} step={1} required value={duration} onChange={e=>setDuration(e.target.value)}/></>}
   <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={shareConfirmed} onChange={e=>setShareConfirmed(e.target.checked)}/><span>{fileMode?'ยืนยันอนุญาตให้ผู้นิเทศที่ได้รับมอบหมายดู PDF นี้ และตรวจแล้วว่าไม่เปิดเผยข้อมูลนักเรียนโดยไม่จำเป็น':'ยืนยันว่าลิงก์ได้รับอนุญาตให้ใช้ ตั้งค่าแชร์เฉพาะผู้มีสิทธิ์ และไม่เปิดเผยข้อมูลนักเรียนโดยไม่จำเป็น'}</span></label>
   {fileMode?<div className="flex flex-wrap gap-2">
    <button type="button" className="primary" disabled={!file||busy||!shareConfirmed} onClick={()=>void savePdfDraft(true)}>บันทึกและส่ง PDF ให้ผู้นิเทศ</button>
    <button type="submit" className="secondary" disabled={!file||busy}>บันทึกแผน PDF</button>
   </div>:<button type="submit" className="primary" disabled={busy||!shareConfirmed||!title.trim()||!link.trim()}>{busy?'กำลังส่ง…':'แนบและส่งลิงก์'}</button>}
  </fieldset>
  {uploadStep&&<p className="notice" role="status">{uploadStep}</p>}
  <p className="text-sm text-slate-600">{fileMode?'ถ้าต้องการให้ผู้นิเทศเห็นทันที ให้ติ๊กยืนยันและกด «บันทึกและส่ง PDF ให้ผู้นิเทศ» ส่วน «บันทึกแผน PDF» จะเก็บเป็นฉบับร่างที่เห็นเฉพาะคุณ':'รายการที่ส่งแล้วจะแสดงให้คุณและผู้นิเทศที่ได้รับมอบหมายเห็น'}</p>
 </form>}</section>
}
