import {useEffect,useState} from 'react'
import {supabase} from './lib/supabase'
import {readReport,reportGroups} from './reportMetrics'
import type {Role} from './roles'
export function ReportingDashboard({role,refresh}:{role:Role;refresh:number}){
 const [counts,setCounts]=useState<Record<string,number|null>>({}),[loading,setLoading]=useState(true),[loadedAt,setLoadedAt]=useState(''),[revision,setRevision]=useState(0),[failed,setFailed]=useState(false)
 const groups=reportGroups(role)
 useEffect(()=>{let live=true;setLoading(true);setCounts({});setLoadedAt('');setFailed(false)
 async function load(){try{
 const user=await supabase.auth.getUser();if(user.error||!user.data.user)throw Error('identity')
 const result=await readReport(supabase,role)
 if(live){setCounts(result);setLoadedAt(new Date().toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'}))}
 }catch{if(live)setFailed(true)}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[role,refresh,revision])
 const incomplete=failed||Object.values(counts).some(n=>n===null)
 return <section className="mt-6 space-y-4 min-w-0" aria-labelledby="report-heading">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="report-heading" className="font-bold text-lg">รายงานภาพรวมการนิเทศ</h2><button type="button" className="secondary" disabled={loading} onClick={()=>setRevision(x=>x+1)}>อัปเดตรายงาน</button></div>
 <p className="text-sm text-slate-600">ข้อมูลจากระบบตามสิทธิ์ของบัญชีนี้ · {role==='admin'?'ภาพรวมบัญชีและสถานศึกษา':role==='director'?'เฉพาะโรงเรียนของคุณ':role==='supervisor'?'เฉพาะงานที่ได้รับมอบหมาย':'เฉพาะงานนิเทศของคุณ'}</p>
 {loading&&<p role="status">กำลังโหลดรายงาน…</p>}{!loading&&incomplete&&<p role="alert" className="error">บางรายการโหลดไม่สำเร็จ แสดง — แทนการตีความว่าไม่มีข้อมูล กรุณาอัปเดตรายงานอีกครั้ง</p>}
 {groups.map(group=><article key={group.title} className="metric min-w-0"><h3 className="font-semibold">{group.title}</h3><p className="text-xs text-slate-600">{group.note}</p><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{group.metrics.map(m=><div className="rounded-xl bg-slate-50 p-3 min-w-0" key={m.id} data-report-metric={m.id}><p className="text-sm break-words">{m.label}</p><strong className="text-2xl tabular-nums text-slate-900">{loading?'…':counts[m.id]??'—'}</strong><p className="text-xs text-slate-500">รายการ</p></div>)}</div></article>)}
 {loadedAt&&<p className="text-xs text-slate-500">โหลดล่าสุด {loadedAt} · จำนวนแต่ละรายการอาจเปลี่ยนระหว่างการอ่าน</p>}
 <p className="text-xs text-slate-600">รายงานการใช้งานระบบรุ่นพัฒนา ไม่ใช่ผลประเมินประสิทธิภาพหรือผลการวิจัยเดิม</p></section>
}
