import {useEffect,useState} from 'react'
import {supabase} from './lib/supabase'
import {currentCalendarMonth,offsetMonth,readCalendar,type CalendarCycle} from './supervisionCalendar'

const statuses:Record<CalendarCycle['status'],string>={planned:'วางแผน',active:'กำลังดำเนินการ',closed:'ปิดรอบแล้ว'}
const day=new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeZone:'UTC'})
const monthText=new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric',timeZone:'UTC'})
const date=(value:string)=>new Date(value+'T00:00:00Z')
type CalendarView={key:string;state:'ready'|'error';rows:CalendarCycle[]}

export function SupervisionCalendar(){
 const [month,setMonth]=useState(currentCalendarMonth),[refresh,setRefresh]=useState(0),[view,setView]=useState<CalendarView|null>(null)
 const key=month+':'+refresh
 const current=view?.key===key?view:null
 useEffect(()=>{
  let live=true
  readCalendar(supabase,month).then(rows=>{if(live)setView({key,state:'ready',rows})}).catch(()=>{if(live)setView({key,state:'error',rows:[]})})
  return()=>{live=false}
 },[key,month])
 return <section className="mt-6 space-y-4 min-w-0" aria-labelledby="calendar-heading">
  <div className="metric"><h2 id="calendar-heading" className="text-lg font-bold">กำหนดการนิเทศรายเดือน</h2>
   <p className="text-sm text-slate-600">แสดงวันเริ่มและวันสิ้นสุดของรอบที่คุณมีสิทธิ์ดู ไม่ใช่เวลานัดรายบุคคล</p>
   <div className="flex flex-wrap items-center gap-2">
    <button type="button" className="secondary" onClick={()=>setMonth(offsetMonth(month,-1))}>เดือนก่อน</button>
    <button type="button" className="secondary" onClick={()=>setMonth(currentCalendarMonth())}>เดือนนี้</button>
    <button type="button" className="secondary" onClick={()=>setMonth(offsetMonth(month,1))}>เดือนถัดไป</button>
    <button type="button" className="secondary" onClick={()=>setRefresh(x=>x+1)}>อัปเดตกำหนดการ</button>
   </div>
   <label className="text-sm">เลือกเดือน<input className="field block max-w-full" type="month" min="2000-01" max="2099-12" value={month} onChange={e=>{if(/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(e.target.value))setMonth(e.target.value)}}/></label>
   <p className="font-semibold" aria-live="polite">{monthText.format(date(month+'-01'))}</p>
  </div>
  {!current&&<p role="status">กำลังโหลดกำหนดการ…</p>}
  {current?.state==='error'&&<p role="alert" className="error">ไม่สามารถแสดงกำหนดการครบถ้วน กรุณากดอัปเดตกำหนดการ หรือลองเลือกเดือนอื่น</p>}
  {current?.state==='ready'&&current.rows.length===0&&<p className="metric">ไม่พบรอบการนิเทศที่คุณมีสิทธิ์ดูในเดือนนี้</p>}
  {current?.state==='ready'&&current.rows.length>0&&<ul className="grid gap-3 lg:grid-cols-2">{current.rows.map(c=><li className="metric min-w-0" key={c.id}><h3 className="font-semibold break-words">{c.title}</h3><p className="text-sm text-slate-700"><time dateTime={c.starts_on}>{day.format(date(c.starts_on))}</time> ถึง <time dateTime={c.ends_on}>{day.format(date(c.ends_on))}</time></p><p className="text-xs text-slate-600">{statuses[c.status]||'ไม่ทราบสถานะ'}</p></li>)}</ul>}
 </section>
}
