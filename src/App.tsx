import {PasswordInput} from './PasswordInput'
import {useEffect,useState,type FormEvent} from 'react'
import type {Session} from '@supabase/supabase-js'
import {supabase,authRecoveryMode,recoverAuthStartup} from './lib/supabase'
import {loginEmail} from './accountIdentity'
import {isRole,roleConfig,type Role} from './roles'
import {InstallControl} from './pwa'
import {WorkPanel,type WorkShortcut} from './WorkPanel'
import {EvidenceOverview} from './EvidenceOverview'
import {FeedbackOverview} from './FeedbackOverview'
import {ReportingDashboard} from './ReportingDashboard'
import {SupervisionCalendar} from './SupervisionCalendar'
import {NavBar,type NavIcon} from './NavBar'
type Identity={uid:string;role:Role;name:string;school:string;schoolId:string|null}
function Brand(){return <div className="flex items-center gap-3">
 <img className="h-16 w-auto shrink-0 rounded-md bg-white" src={import.meta.env.BASE_URL+'rmutr-emblem.jpg'} alt="ตรามหาวิทยาลัยเทคโนโลยีราชมงคลรัตนโกสินทร์" width={744} height={1024}/>
 <div className="min-w-0"><p className="break-words text-base font-bold leading-snug">ระบบนิเทศการสอนดิจิทัลเชิงตอบโต้</p><p className="text-xs opacity-80">Digital Supervision System</p></div>
 </div>}
function Login(){const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const identifier=loginEmail(email);if(!identifier){setError('กรุณาตรวจสอบชื่อผู้ใช้หรืออีเมล');return}const {error}=await supabase.auth.signInWithPassword({email:identifier,password});if(error)setError('เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบบัญชีและรหัสผ่าน')}catch{setError('ไม่สามารถเชื่อมต่อระบบได้')}finally{setBusy(false);setPassword('')}}return <div className="guest-shell"><main className="login-grid"><section id="guest-about" className="hero"><Brand/><div><span className="eyebrow">การนิเทศแบบ 3R</span><h1>นิเทศเพื่อพัฒนา<br/>เรียนรู้ไปด้วยกัน</h1><p className="mt-5 leading-8 text-slate-200">เสริมสร้างสมรรถนะการจัดการเรียนรู้ของครูใหม่ ด้วยกระบวนการนิเทศ 3R</p><div className="mt-8 space-y-3">{[['Real-time','สื่อสารอย่างทันท่วงที'],['Reflective','สะท้อนคิดจากการปฏิบัติ'],['Responsive','ตอบสนองอย่างตรงจุด']].map(([a,b])=><div className="hero-row" key={a}><strong>{a}</strong><span>{b}</span></div>)}</div></div><small>กลุ่มเครือข่ายพัฒนาคุณภาพการศึกษาหนองกุ่ม</small></section><section id="guest-login" className="login-panel min-[801px]:grid-rows-[minmax(3.5rem,1fr)_auto_minmax(3.5rem,1fr)]"><form onSubmit={submit} className="login-form min-[801px]:row-start-2"><p className="eyebrow text-sky-800">ยินดีต้อนรับ</p><h2 className="text-3xl font-bold mt-2">เข้าสู่ระบบ</h2><p className="text-slate-500 mt-2 mb-7">ใช้บัญชีที่ได้รับจากผู้ดูแลระบบ</p><label htmlFor="email">ชื่อผู้ใช้หรืออีเมล</label><input id="email" type="text" autoCapitalize="none" spellCheck={false} autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/><label htmlFor="password">รหัสผ่าน</label><PasswordInput id="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>{error&&<p role="alert" className="error">{error}</p>}<button className="primary w-full" disabled={busy}>{busy?'กำลังเข้าสู่ระบบ…':'เข้าสู่ระบบ'}</button><div id="guest-install" className="mt-5"><InstallControl/></div><p className="text-xs text-slate-500 mt-5">รุ่นพัฒนาเบื้องต้น • ไม่ใช่ระบบที่ผ่านการประเมินในงานวิจัยเดิม</p></form><footer id="system-admin-credit" className="mt-4 self-end justify-self-end text-right text-slate-600 min-[801px]:row-start-3"><p className="text-xs leading-5">ผู้ดูแลระบบ</p><p className="text-sm font-semibold leading-6 text-slate-800">นางสาวลินดา รัตนเนตร</p></footer></section></main><GuestNavigation/></div>}
function GuestNavigation(){const [active,setActive]=useState('login');const items=[{id:'login',label:'เข้าสู่ระบบ',icon:'login' as const},{id:'about',label:'เกี่ยวกับระบบ',icon:'info' as const},{id:'install',label:'ติดตั้งแอป',icon:'download' as const}];function navigate(id:string){setActive(id);document.getElementById('guest-'+id)?.scrollIntoView({block:'start',behavior:'auto'});if(id==='login')document.getElementById('email')?.focus({preventScroll:true})}return <NavBar items={items} active={active} onSelect={navigate} mobile label="เมนูมือถือก่อนเข้าสู่ระบบ"/>}
type Tab='home'|'work'|'calendar'|'account'
function Dashboard({identity,onLogout}:{identity:Identity;onLogout:()=>void}){
 const config=roleConfig[identity.role];const [tab,setTab]=useState<Tab>('home');const [shortcut,setShortcut]=useState<WorkShortcut>('assignments');const [feedbackAssignment,setFeedbackAssignment]=useState('');const [counts,setCounts]=useState<(number|null)[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState(false);const [refresh,setRefresh]=useState(0);
 useEffect(()=>{let live=true;setLoading(true);setError(false);Promise.all(config.metrics.map(async m=>{const r=await supabase.from(m.table).select('id',{count:'exact',head:true});if(r.error)throw r.error;return r.count})).then(v=>{if(live)setCounts(v)}).catch(()=>{if(live){setCounts([]);setError(true)}}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[config,refresh,tab]);
 const tabs:{id:Tab;label:string;icon:NavIcon}[]=[{id:'home',label:'หน้าหลัก',icon:'home'},{id:'work',label:identity.role==='admin'?'จัดการผู้ใช้':'งานนิเทศ',icon:identity.role==='admin'?'user':'clipboard'},...(identity.role==='admin'?[]:[{id:'calendar' as const,label:'ปฏิทิน',icon:'calendar' as const}]),{id:'account',label:'บัญชี',icon:'user'}];
 function openFeedback(assignmentId=''){setFeedbackAssignment(assignmentId);setShortcut('messages');setTab('work')}
 function menu(mobile:boolean){return <NavBar items={tabs} active={tab} onSelect={id=>{setFeedbackAssignment('');setShortcut('assignments');setTab(id as Tab)}} mobile={mobile} label={mobile?'เมนูมือถือ':'เมนูหลัก'}/>}
 return <div className="dashboard"><aside><Brand/>{menu(false)}<p className="text-xs opacity-70 mt-auto">3R • รุ่นพัฒนา 0.2.1</p></aside><main className="content"><header className="app-header"><div><p className="text-sm text-slate-500">{identity.school}</p><h1 className="text-xl font-bold">{tab==='home'?'แดชบอร์ด'+config.title:tab==='work'?(identity.role==='admin'?'จัดการผู้ใช้':'งานนิเทศ'):tab==='calendar'?'ปฏิทินการนิเทศ':'บัญชีของฉัน'}</h1></div><div className="avatar" aria-hidden="true">{identity.name.slice(0,1)}</div></header>
 {tab==='home'&&<><section className="welcome mt-6"><p className="text-sm opacity-85">ยินดีต้อนรับ</p><h2 className="text-2xl font-bold mt-1">{identity.name}</h2><p className="mt-2">{config.description}</p>{identity.role==='admin'&&<button className="secondary mt-4" type="button" onClick={()=>setTab('work')}>เปิดหน้าจัดการผู้ใช้</button>}</section><div className="flex justify-between items-center mt-6"><h2 className="font-bold text-lg">ข้อมูลภาพรวม</h2><button className="secondary" onClick={()=>setRefresh(x=>x+1)} disabled={loading}>รีเฟรช</button></div>{error&&<p role="alert" className="error mt-3">ไม่สามารถโหลดข้อมูลได้ กรุณาลองใหม่</p>}<div className="metric-grid mt-4">{config.metrics.map((m,i)=>{const body=<><p className="text-slate-600 text-sm">{m.label}</p><strong className="text-3xl text-slate-900">{loading?'…':counts[i]??'—'}</strong></>;const target:WorkShortcut=m.table==='lesson_plans'?(counts[i]===0?'attach-plan':'evidence'):m.table==='reflections'?'reflections':'assignments';return identity.role==='teacher'?<button type="button" className="metric text-left" key={m.table} onClick={()=>{setShortcut(target);setTab('work')}}>{body}<span className="text-xs font-medium text-sky-800">ดูรายละเอียด ›</span></button>:<article className="metric" key={m.table}>{body}<p className="text-xs text-slate-500">ข้อมูลตามสิทธิ์</p></article>})}</div>{identity.role==='teacher'&&<section className="metric mt-4 space-y-3" aria-label="ทางลัดส่งหลักฐานและตอบกลับ"><h3 className="font-semibold">ส่งหลักฐานและตอบกลับผู้นิเทศ</h3>{!loading&&!error&&counts[0]===0&&<p className="text-sm text-slate-600">บัญชีนี้ยังไม่เห็นงานนิเทศ ให้ ผอ. ตรวจการมอบหมายและเปิดรอบก่อนส่งหลักฐานหรือพิมพ์ตอบ</p>}<div className="grid gap-2 sm:grid-cols-3">{([['attach-plan','แนบไฟล์ PDF'],['video','แนบลิงก์ YouTube'],['messages','พิมพ์ตอบผู้นิเทศ']] as const).map(([id,label])=><button type="button" key={id} className="secondary" onClick={()=>{setShortcut(id);setTab('work')}}>{label}</button>)}</div></section>}{identity.role==='teacher'&&<FeedbackOverview uid={identity.uid} refresh={refresh} onOpen={openFeedback}/>}
 {(identity.role==='director'||identity.role==='supervisor')&&<section className="metric mt-4" aria-label="สะท้อนผลและให้ข้อเสนอแนะ">
 <h3 className="font-semibold">สะท้อนผลและให้ข้อเสนอแนะ</h3>
 <p className="text-sm text-slate-600">ส่งถึงครูผู้รับการนิเทศที่ได้รับมอบหมายโดยตรง ไม่ต้องรอเผยแพร่ผลประเมิน</p>
 <button type="button" className="primary" onClick={()=>openFeedback()}>เลือกงานเพื่อเขียนข้อเสนอแนะ</button>
 </section>}
 {identity.role!=='admin'&&<EvidenceOverview role={identity.role} uid={identity.uid} refresh={refresh} onFeedback={openFeedback} onOpenWork={()=>{setFeedbackAssignment('');setShortcut('assignments');setTab('work')}}/>}<ReportingDashboard role={identity.role} refresh={refresh} school={identity.school}/><section className="metric mt-6"><h2 className="font-bold">แนวคิดการนิเทศ 3R</h2><div className="grid sm:grid-cols-3 gap-3">{[['Real-time','สื่อสารและแจ้งเตือน'],['Reflective','สะท้อนคิดและเรียนรู้'],['Responsive','พัฒนาอย่างตรงจุด']].map(([a,b])=><div className="rounded-xl bg-slate-50 p-4" key={a}><strong>{a}</strong><p className="text-sm mt-1 text-slate-600">{b}</p></div>)}</div></section></>}
 {tab==='work'&&<WorkPanel role={identity.role} uid={identity.uid} shortcut={shortcut} feedbackAssignment={feedbackAssignment} person={{name:identity.name,school:identity.school}}/>}
 {tab==='calendar'&&identity.role!=='admin'&&<SupervisionCalendar/>}
 {tab==='account'&&<section className="metric mt-6"><h2 className="font-bold text-xl">{identity.name}</h2><p>{config.title} · {identity.school}</p><InstallControl/><button className="secondary" onClick={onLogout}>ออกจากระบบ</button></section>}
 </main>{menu(true)}</div>
}
function Authenticated({uid,revision,onLogout}:{uid:string;revision:number;onLogout:()=>void}){
 const [identity,setIdentity]=useState<Identity|null>(null),[checking,setChecking]=useState(true),[blocked,setBlocked]=useState(''),[retry,setRetry]=useState(0)
 useEffect(()=>{
  let active=true
  setChecking(true)
  setBlocked('')
  function deny(reason:string){if(active){setIdentity(null);setBlocked(reason)}}
  async function load(){
   try{
    const user=await supabase.auth.getUser()
    if(user.error||user.data.user?.id!==uid)throw new Error('session')
    const [r,p]=await Promise.all([
     supabase.from('user_roles').select('role,active,school_id').eq('user_id',uid).maybeSingle(),
     supabase.from('profiles').select('display_name').eq('id',uid).maybeSingle(),
    ])
    if(!active)return
    if(r.error||p.error)throw new Error('lookup')
    if(!r.data?.active||!isRole(r.data.role)||!p.data){deny('บัญชีนี้ยังไม่ได้รับสิทธิ์ กรุณาติดต่อผู้ดูแลระบบ');return}
    let school='ส่วนกลาง'
    if(r.data.school_id){
     const s=await supabase.from('schools').select('name,active').eq('id',r.data.school_id).maybeSingle()
     if(s.error||!s.data?.active){deny('สถานศึกษานี้ไม่สามารถใช้งานได้');return}
     school=s.data.name
    }
    if(active)setIdentity({uid,role:r.data.role,name:p.data.display_name,school,schoolId:r.data.school_id})
   }catch{deny('ไม่สามารถตรวจสอบสิทธิ์ได้ กรุณาเข้าสู่ระบบใหม่')}
   finally{if(active)setChecking(false)}
  }
  void load()
  return()=>{active=false}
 },[uid,revision,retry])
 useEffect(()=>{
  const refresh=()=>setRetry(x=>x+1)
  window.addEventListener('focus',refresh)
  return()=>window.removeEventListener('focus',refresh)
 },[])
 // Native file pickers refocus the window. Revalidate without unmounting the form for the
 // same account and scope; a denied lookup clears identity and a changed scope remounts it.
 if(identity?.uid===uid)return <Dashboard key={JSON.stringify([uid,identity.role,identity.schoolId])} identity={identity} onLogout={onLogout}/>
 if(checking||!blocked)return <main className="center"><div className="metric"><p role="status">กำลังตรวจสอบสิทธิ์…</p><button className="secondary" onClick={()=>window.location.reload()}>โหลดระบบใหม่</button></div></main>
 return <main className="center"><div className="metric"><h1 className="font-bold">ไม่สามารถเข้าใช้งาน</h1><p className="my-4" role="alert">{blocked}</p><button className="secondary" onClick={()=>setRetry(x=>x+1)}>ลองตรวจสอบสิทธิ์อีกครั้ง</button><button className="primary" onClick={onLogout}>ออกจากระบบ</button></div></main>
}
const AUTH_STARTUP_TIMEOUT_MS=12000
export default function App(){
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false),[timedOut,setTimedOut]=useState(false),[revision,setRevision]=useState(0),[logoutError,setLogoutError]=useState('')
 useEffect(()=>{
  let active=true
  const deadline=window.setTimeout(()=>{if(active&&!recoverAuthStartup())setTimedOut(true)},AUTH_STARTUP_TIMEOUT_MS)
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{
   if(!active)return
   window.clearTimeout(deadline)
   setSession(s);setReady(true);setTimedOut(false)
   if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED')setRevision(x=>x+1)
  })
  return()=>{active=false;window.clearTimeout(deadline);subscription.unsubscribe()}
 },[])
 useEffect(()=>{
  if(!ready&&timedOut&&!authRecoveryMode){
   const online=()=>{recoverAuthStartup()}
   window.addEventListener('online',online)
   return()=>window.removeEventListener('online',online)
  }
 },[ready,timedOut])
 async function logout(){setLogoutError('');try{const {error}=await supabase.auth.signOut();if(error)throw error;setSession(null)}catch{setLogoutError('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง')}}
 if(!ready)return <main className="center"><div className="metric max-w-md space-y-4">
  <p role="status">{timedOut?'ไม่สามารถเริ่มต้นระบบได้ในเวลาที่กำหนด':'กำลังเริ่มต้นระบบ…'}</p>
  {timedOut&&<p className="text-sm text-slate-600">ระบบไม่สามารถเชื่อมต่อได้ในขณะนี้ กรุณาตรวจสอบอินเทอร์เน็ต ระบบจะลองกู้คืนเมื่อกลับมาออนไลน์ โดยไม่ต้องล้างข้อมูลหรือติดตั้งแอปใหม่</p>}
  <button className="secondary" onClick={()=>window.location.reload()}>โหลดระบบใหม่</button>
  {timedOut&&<a className="secondary inline-block" href={import.meta.env.BASE_URL+'?retry='+Date.now()} target="_blank" rel="noopener noreferrer">ลองเปิดในเบราว์เซอร์</a>}
 </div></main>
 if(!session)return <Login/>
 return <>{logoutError&&<p role="alert" className="error">{logoutError}</p>}<Authenticated key={session.user.id} uid={session.user.id} revision={revision} onLogout={()=>void logout()}/></>
}
