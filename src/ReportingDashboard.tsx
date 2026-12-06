import {useEffect,useState} from 'react'
import {supabase} from './lib/supabase'
import {readReport,reportGroups,readReportAssignments,scopedAssignmentIds} from './reportMetrics'
import type {ReportAssignment,ReportSelection} from './reportMetrics'
import type {Role} from './roles'
export function ReportingDashboard({role,refresh,school}:{role:Role;refresh:number;school:string}){
 const [counts,setCounts]=useState<Record<string,number|null>>({}),[loading,setLoading]=useState(true),[loadedAt,setLoadedAt]=useState(''),[revision,setRevision]=useState(0),[failed,setFailed]=useState(false)
 const [scope,setScope]=useState<ReportSelection>({cycleId:'',teacherId:''}),[choices,setChoices]=useState<ReportAssignment[]>([]),[shownScope,setShownScope]=useState(''),[filtersUnavailable,setFiltersUnavailable]=useState(false)
 const scopeKey=JSON.stringify(scope)
 const groups=reportGroups(role)
 const filtered=Boolean(scope.cycleId||scope.teacherId)
 const cycles=[...new Map(choices.filter(row=>row.cycle).map(row=>[row.cycle_id,row.cycle!.title])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'th'))
 const teachers=[...new Map(choices.filter(row=>row.teacher&&(!scope.cycleId||row.cycle_id===scope.cycleId)).map(row=>[row.teacher_id,row.teacher!.display_name])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'th'))
 const scopeLabel=[scope.cycleId?'รอบ: '+(cycles.find(([id])=>id===scope.cycleId)?.[1]??'ไม่พบรอบ'):'',scope.teacherId?'ครู: '+(teachers.find(([id])=>id===scope.teacherId)?.[1]??'ไม่พบครู'):''].filter(Boolean).join(' · ')
 function changeScope(next:ReportSelection){setLoading(true);setCounts({});setLoadedAt('');setShownScope('');setScope(next)}
 useEffect(()=>{let live=true;setLoading(true);setCounts({});setLoadedAt('');setFailed(false)
 async function load(){try{
 const user=await supabase.auth.getUser();if(user.error||!user.data.user)throw Error('identity')
 if(role!=='admin'){
  try{const rows=await readReportAssignments(supabase)
   if(!live)return
   setChoices(rows);setFiltersUnavailable(false)
   if((scope.cycleId&&!rows.some(row=>row.cycle_id===scope.cycleId&&row.cycle))||(scope.teacherId&&!rows.some(row=>row.teacher_id===scope.teacherId&&row.teacher&&(!scope.cycleId||row.cycle_id===scope.cycleId))))throw Error('scope_unavailable')
   const result=await readReport(supabase,role,filtered?scopedAssignmentIds(rows,scope):undefined)
   if(live){setCounts(result);setShownScope(scopeKey);setLoadedAt(new Date().toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'}))}
   return
  }catch(e){if(!live)return;setChoices([]);setFiltersUnavailable(true);if(filtered)throw e}
 }
 const result=await readReport(supabase,role)
 if(live){setCounts(result);setShownScope(scopeKey);setLoadedAt(new Date().toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'}))}
 }catch{if(live)setFailed(true)}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[role,refresh,revision,scope,scopeKey,filtered])
 const incomplete=failed||groups.some(g=>g.metrics.some(m=>typeof counts[m.id]!=='number'))
 const canPrint=!loading&&!incomplete&&shownScope===scopeKey&&Boolean(loadedAt)
 return <section className="report-print-root mt-6 space-y-4 min-w-0" aria-labelledby="report-heading">
 <header className="report-header"><p className="report-print-only">ระบบนิเทศการสอนดิจิทัลเชิงตอบโต้</p><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="report-heading" className="font-bold text-lg">รายงานภาพรวมการนิเทศ</h2><div className="report-actions flex flex-wrap gap-2"><button type="button" className="secondary" disabled={loading} onClick={()=>setRevision(x=>x+1)}>อัปเดตรายงาน</button><button type="button" className="primary" disabled={!canPrint} onClick={()=>{if(canPrint)window.print()}}>พิมพ์ / บันทึก PDF</button></div></div><p className="text-sm text-slate-600 break-words">สังกัด: {school}</p></header>
 {role!=='admin'&&<fieldset className="report-actions metric min-w-0">
  <legend className="font-semibold">กรองรายงานตามรอบหรือครู</legend>
  {filtersUnavailable&&<p className="text-sm text-slate-600">ไม่สามารถโหลดตัวกรองได้ กรุณาอัปเดตรายงาน</p>}
  <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">รอบการนิเทศ<select className="field w-full" value={scope.cycleId} disabled={loading||filtersUnavailable||cycles.length===0} onChange={e=>changeScope({cycleId:e.target.value,teacherId:''})}><option value="">ทุกรอบตามสิทธิ์</option>{cycles.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>
  {role!=='teacher'&&<label className="text-sm">ครูผู้รับการนิเทศ<select className="field w-full" value={scope.teacherId} disabled={loading||filtersUnavailable||teachers.length===0} onChange={e=>changeScope({...scope,teacherId:e.target.value})}><option value="">ครูทุกคนตามสิทธิ์</option>{teachers.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}</div>
  {filtered&&<button type="button" className="secondary" onClick={()=>changeScope({cycleId:'',teacherId:''})}>ล้างตัวกรอง</button>}
 </fieldset>}
 {filtered&&<p className="text-sm font-semibold break-words">ขอบเขตรายงาน: {scopeLabel}</p>}
 <p className="text-sm text-slate-600">ข้อมูลจากระบบตามสิทธิ์ของบัญชีนี้ · {role==='admin'?'ภาพรวมบัญชีและสถานศึกษา':role==='director'?'เฉพาะโรงเรียนของคุณ':role==='supervisor'?'เฉพาะงานที่ได้รับมอบหมาย':'เฉพาะงานนิเทศของคุณ'}</p>
 {loading&&<p role="status">กำลังโหลดรายงาน…</p>}{!loading&&incomplete&&<p role="alert" className="error">บางรายการโหลดไม่สำเร็จ แสดง — แทนการตีความว่าไม่มีข้อมูล กรุณาอัปเดตรายงานอีกครั้ง</p>}
 {groups.map(group=><article key={group.title} className="metric report-group min-w-0"><h3 className="font-semibold">{group.title}</h3><p className="text-xs text-slate-600">{group.note}</p><div className="report-grid grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{group.metrics.map(m=><div className="rounded-xl bg-slate-50 p-3 min-w-0" key={m.id} data-report-metric={m.id}><p className="text-sm break-words">{m.label}</p><strong className="text-2xl tabular-nums text-slate-900">{loading?'…':counts[m.id]??'—'}</strong><p className="text-xs text-slate-500">รายการ</p></div>)}</div></article>)}
 {loadedAt&&<p className="text-xs text-slate-500">โหลดล่าสุด {loadedAt} · จำนวนแต่ละรายการอาจเปลี่ยนระหว่างการอ่าน</p>}
 <p className="report-actions text-xs text-slate-600">เลือก Save as PDF / บันทึกเป็น PDF ในหน้าต่างพิมพ์ของอุปกรณ์ ระบบไม่ส่งไฟล์รายงานไปยังบริการอื่น</p><p className="text-xs text-slate-600">รายงานการใช้งานระบบรุ่นพัฒนา ไม่ใช่ผลประเมินประสิทธิภาพหรือผลการวิจัยเดิม</p></section>
}
