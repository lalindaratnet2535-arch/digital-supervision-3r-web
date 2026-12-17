import {useEffect,useState,type FormEvent} from 'react'
import {supabase} from './lib/supabase'
import {supervisorPositions,isSupervisorPosition,type SupervisorPosition} from './supervisorPositions'
type Cycle={id:string;title:string;starts_on:string;ends_on:string;status:string}
type Person={id:string;name:string;role:string;active:boolean;position:SupervisorPosition|null}
type Assignment={id:string;cycle_id:string;teacher_id:string;supervisor_id:string;status:string}
export function PlanningPanel({onChange,refresh,pilotEnabled}:{onChange:()=>void;refresh:number;pilotEnabled:boolean}){
 const [directorId,setDirectorId]=useState(''),[school,setSchool]=useState(''),[cycles,setCycles]=useState<Cycle[]>([]),[people,setPeople]=useState<Person[]>([]),[assignments,setAssignments]=useState<Assignment[]>([]),[title,setTitle]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[cycle,setCycle]=useState(''),[teacherIds,setTeacherIds]=useState<string[]>([]),[teacherSearch,setTeacherSearch]=useState(''),[supervisor,setSupervisor]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0)
 useEffect(()=>{let live=true;setLoading(true);setError('');async function load(){try{
  const u=await supabase.auth.getUser();if(u.error||!u.data.user)throw Error('identity')
  const role=await supabase.from('user_roles').select('school_id,role,active').eq('user_id',u.data.user.id).single()
  if(role.error||role.data.role!=='director'||!role.data.active||!role.data.school_id)throw Error('role')
  const s=role.data.school_id as string
  const [c,r,p,a]=await Promise.all([
   supabase.from('supervision_cycles').select('id,title,starts_on,ends_on,status').eq('school_id',s).order('starts_on',{ascending:false}),
   supabase.from('user_roles').select('user_id,role,active,supervisor_position').eq('school_id',s).in('role',['teacher','supervisor','director']),
   supabase.from('profiles').select('id,display_name'),
   supabase.from('supervision_assignments').select('id,cycle_id,teacher_id,supervisor_id,status')
  ])
  if(c.error||r.error||p.error||a.error)throw Error('load')
  if(live){const own=u.data.user.id;setDirectorId(own);setSupervisor(old=>old||own);setSchool(s);setCycles(c.data||[]);setAssignments(a.data||[]);setPeople((r.data||[]).filter(x=>x.role!=='director'||x.user_id===own).map(x=>({id:x.user_id,role:x.role,active:x.active,position:isSupervisorPosition(x.supervisor_position)?x.supervisor_position:null,name:p.data?.find(y=>y.id===x.user_id)?.display_name||'ไม่พบชื่อบัญชี'})));setCycle(old=>c.data?.some(x=>x.id===old&&(x.status==='planned'||x.status==='active'))?old:'')}
 }catch{if(live){setDirectorId('');setSupervisor('');setSchool('');setCycles([]);setPeople([]);setAssignments([]);setError('ไม่สามารถโหลดข้อมูลวางแผนตามสิทธิ์ได้')}}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[revision,refresh])
 async function mutate(operation:()=>PromiseLike<{error:unknown;data:unknown}>,success:string){if(busy||loading||!school)return false;setBusy(true);setError('');setNotice('');try{const r=await operation();if(r.error||!r.data)throw Error('denied');setNotice(success);setRevision(x=>x+1);onChange();return true}catch{setError('บันทึกไม่สำเร็จ ตรวจสอบสิทธิ์ สถานะรอบ และข้อมูลที่กรอก หรือการเปิดใช้ฐานข้อมูลรุ่นนี้');return false}finally{setBusy(false)}}
 async function create(e:FormEvent){e.preventDefault();if(!title.trim()||!start||!end||end<start){setError('กรุณาระบุชื่อรอบและช่วงวันที่ให้ถูกต้อง');return}if(await mutate(()=>supabase.from('supervision_cycles').insert({school_id:school,title:title.trim(),starts_on:start,ends_on:end}).select('id').single(),'สร้างรอบนิเทศแล้ว')){setTitle('');setStart('');setEnd('')}}
 const chosenCycle=cycles.find(c=>c.id===cycle)
 const canAssign=chosenCycle?.status==='planned'
 const assignedTeachers=new Set(assignments.filter(a=>a.cycle_id===cycle&&a.status!=='cancelled').map(a=>a.teacher_id))
 const teachers=people.filter(p=>p.role==='teacher').sort((a,b)=>a.name.localeCompare(b.name,'th'))
 const eligibleTeachers=teachers.filter(p=>canAssign&&p.active&&!assignedTeachers.has(p.id))
 const selectedTeachers=teacherIds.filter(id=>eligibleTeachers.some(p=>p.id===id))
 const search=teacherSearch.trim().toLocaleLowerCase('th')
 const visibleTeachers=teachers.filter(p=>p.name.toLocaleLowerCase('th').includes(search))
 const visibleEligible=visibleTeachers.filter(p=>canAssign&&p.active&&!assignedTeachers.has(p.id))
 const allVisibleSelected=visibleEligible.length>0&&visibleEligible.every(p=>selectedTeachers.includes(p.id))
 function toggleVisible(){
  const visible=new Set(visibleEligible.map(p=>p.id))
  setTeacherIds(ids=>allVisibleSelected?ids.filter(id=>!visible.has(id)):[...new Set([...ids,...visible])])
 }
 async function assign(e:FormEvent){
  e.preventDefault()
  if(!cycles.some(c=>c.id===cycle&&c.status==='planned')||!selectedTeachers.length||!people.some(p=>p.id===supervisor&&p.active&&(p.role==='supervisor'&&p.position!==null||p.id===directorId&&p.role==='director'))){setError('เลือกรอบที่ยังวางแผน ครู และผู้นิเทศให้ครบ');return}
  const batch=selectedTeachers.map(teacher_id=>({cycle_id:cycle,teacher_id,supervisor_id:supervisor}))
  if(await mutate(()=>supabase.from('supervision_assignments').insert(batch).select('id'),`มอบหมายงานแล้ว ${batch.length} คน`)){
   setTeacherIds([]);setTeacherSearch('');setSupervisor(directorId)
  }
 }
 const disabled=loading||busy||!school
 return <section className="space-y-4"><h2 className="font-bold text-xl">วางแผนการนิเทศ</h2><p className="text-sm text-slate-600">สร้างรอบนิเทศและมอบหมายผู้รับผิดชอบภายในโรงเรียน ก่อนเปิดรอบให้ครูดำเนินการ ใช้ข้อมูลจำลองในเวอร์ชันทดสอบ</p>{error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="notice">{notice}</p>}{loading&&<p role="status">กำลังโหลดข้อมูล…</p>}
 <div className="grid gap-4 lg:grid-cols-2"><form className="metric" onSubmit={e=>void create(e)}><h3 className="font-bold">1. สร้างรอบนิเทศ</h3><label htmlFor="cycle-title">ชื่อรอบนิเทศ</label><input id="cycle-title" className="field" maxLength={200} required value={title} onChange={e=>setTitle(e.target.value)}/><div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor="cycle-start">วันเริ่มต้น</label><input className="field" id="cycle-start" type="date" required value={start} onChange={e=>setStart(e.target.value)}/></div><div><label htmlFor="cycle-end">วันสิ้นสุด</label><input className="field" id="cycle-end" type="date" required min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)}/></div></div><button className="primary" disabled={disabled}>สร้างรอบนิเทศ</button></form>
 <form className="metric" onSubmit={e=>void assign(e)}>
  <h3 className="font-bold">2. มอบหมายงาน</h3>
  <label htmlFor="assign-cycle">รอบนิเทศ</label>
  <select className="field" id="assign-cycle" required value={cycle} onChange={e=>{setCycle(e.target.value);setTeacherIds([]);setTeacherSearch('')}}>
   <option value="">เลือกรอบนิเทศ</option>
   {cycles.filter(c=>c.status==='planned'||c.status==='active').map(c=><option key={c.id} value={c.id}>{c.title}{c.status==='active'?' (เปิดรอบแล้ว)':''}</option>)}
  </select>
  <fieldset className="min-w-0 space-y-2" disabled={disabled||!chosenCycle}>
   <legend className="font-medium">ครูผู้รับการนิเทศ (เลือกได้หลายคน)</legend>
   {!chosenCycle?<p className="text-sm text-slate-600">เลือกรอบนิเทศเพื่อดูรายชื่อครู</p>:<>
    {!canAssign&&<p className="text-sm text-slate-600">รอบนี้เปิดแล้ว ดูรายชื่อได้ แต่มอบหมายเพิ่มได้เฉพาะรอบที่ยังวางแผน</p>}
    {!teachers.length?<p className="text-sm text-slate-600">ยังไม่มีบัญชีบทบาทครูในโรงเรียนนี้</p>:<>
     <label htmlFor="teacher-search" className="sr-only">ค้นหาครู</label>
     <input className="field" id="teacher-search" type="search" placeholder="ค้นหาชื่อครู" value={teacherSearch} onChange={e=>setTeacherSearch(e.target.value)}/>
     {canAssign&&<button type="button" className="secondary" disabled={!visibleEligible.length} onClick={toggleVisible}>{allVisibleSelected?'ยกเลิกเลือกทั้งหมดที่มอบหมายได้':'เลือกครูทั้งหมดที่มอบหมายได้'}</button>}
     {!visibleTeachers.length?<p className="text-sm text-slate-600">ไม่พบชื่อครูที่ค้นหา</p>:<ul aria-label="รายชื่อครูในโรงเรียน" className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-1">
      {visibleTeachers.map(p=>{
       const assigned=assignedTeachers.has(p.id)
       const selectable=canAssign&&p.active&&!assigned
       return <li key={p.id} className={selectable?'':'rounded-md bg-slate-50 px-3 py-2'}>
        {selectable?<label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 hover:bg-slate-50">
         <input type="checkbox" checked={selectedTeachers.includes(p.id)} onChange={e=>{const checked=e.target.checked;setTeacherIds(ids=>checked?[...new Set([...ids,p.id])]:ids.filter(id=>id!==p.id))}}/>
         <span className="min-w-0 break-words">{p.name}</span>
        </label>:<>
         <p className="break-words font-medium">{p.name}</p>
         <p className="text-sm text-slate-600">{[assigned?'มอบหมายแล้วในรอบนี้':'',!p.active?'ปิดสิทธิ์เข้าใช้งาน ให้ผู้ดูแลระบบเปิดสิทธิ์ก่อน':!assigned&&!canAssign?'ยังไม่ได้รับมอบหมาย':''].filter(Boolean).join(' · ')}</p>
        </>}
       </li>
      })}
     </ul>}
    </>}
    {canAssign&&teachers.length>0&&!eligibleTeachers.length&&<p className="text-sm text-slate-600">ไม่มีครูที่ยังไม่ได้รับมอบหมายในรอบนี้และมีสิทธิ์ใช้งาน</p>}
    {canAssign&&<p className="text-sm text-slate-600" aria-live="polite">เลือกแล้ว {selectedTeachers.length} คน</p>}
   </>}
  </fieldset>
  <fieldset className="min-w-0 space-y-2" disabled={disabled||!canAssign}>
   <p className="text-sm text-slate-600">ครูที่เลือกชุดนี้จะได้ผู้นิเทศคนเดียวกัน หากต้องการผู้นิเทศคนอื่น ให้มอบหมายครูอีกชุดในรอบเดิม</p>
   <label htmlFor="assign-supervisor">ผู้นิเทศ</label>
   <select className="field" id="assign-supervisor" required value={supervisor} onChange={e=>setSupervisor(e.target.value)}>
    <option value="">เลือกผู้นิเทศ</option>
    {people.filter(p=>p.id===directorId&&p.active).map(p=><option key={p.id} value={p.id}>ผู้อำนวยการโรงเรียน (ค่าเริ่มต้น) · {p.name}</option>)}
    {people.filter(p=>p.active&&p.role==='supervisor'&&p.position!==null).map(p=><option key={p.id} value={p.id}>{p.name} · {p.position&&supervisorPositions[p.position]}</option>)}
   </select>
   <button className="primary" disabled={disabled||!canAssign||!selectedTeachers.length||!supervisor}>บันทึกการมอบหมาย</button>
  </fieldset>
 </form></div>
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">3. ปฏิทินและสถานะรอบนิเทศ</h3><button type="button" className="secondary" disabled={disabled} onClick={()=>setRevision(x=>x+1)}>อัปเดตสถานะรอบ</button></div>{!loading&&cycles.length===0&&<p className="metric">ยังไม่มีรอบนิเทศ</p>}{cycles.map(c=>{const rows=assignments.filter(a=>a.cycle_id===c.id);const done=rows.filter(a=>a.status==='completed').length;const closeable=rows.length>0&&done===rows.length;return <article key={c.id} className="metric"><div className="flex flex-wrap items-start justify-between gap-2"><div><strong>{c.title}</strong><p className="text-sm text-slate-600">{c.starts_on} – {c.ends_on}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-sm">{c.status==='planned'?'วางแผน':c.status==='active'?'เปิดรอบแล้ว':'ปิดรอบ'}</span></div><p className="text-sm">งานที่มอบหมาย {rows.length} รายการ</p>{rows.map(a=><p className="text-sm" key={a.id}>{people.find(p=>p.id===a.teacher_id)?.name||'ครู'} → {people.find(p=>p.id===a.supervisor_id)?.name||'ผู้นิเทศ'} · {a.status==='completed'?'นิเทศเสร็จแล้ว':a.status==='cancelled'?'ยกเลิก':c.status==='active'?'ยังไม่เสร็จ':'มอบหมายแล้ว'}</p>)}{c.status==='planned'&&<button type="button" className="secondary" disabled={disabled||!rows.some(a=>a.status==='assigned')} onClick={()=>void mutate(()=>supabase.from('supervision_cycles').update({status:'active'}).eq('id',c.id).eq('status','planned').select('id').single(),'เปิดรอบนิเทศแล้ว')}>เปิดรอบนิเทศ</button>}{c.status==='active'&&pilotEnabled&&<div className="space-y-2"><p className="text-sm">นิเทศเสร็จ {done} จาก {rows.length} คน</p>{!closeable&&<p className="text-sm text-slate-600">ปิดรอบได้เมื่อครูที่ได้รับมอบหมายทุกคนนิเทศเสร็จ</p>}<button type="button" className="secondary" disabled={disabled||!closeable} onClick={()=>{if(window.confirm('ยืนยันปิดรอบนิเทศนี้? ครูและผู้นิเทศจะไม่สามารถเพิ่มหรือแก้ไขงานในรอบนี้ได้'))void mutate(()=>supabase.rpc('close_supervision_cycle',{p_cycle_id:c.id}),'ปิดรอบนิเทศแล้ว')}}>ปิดรอบนิเทศ</button></div>}</article>})}
 </section>
}
