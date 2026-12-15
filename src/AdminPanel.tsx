import {useEffect,useState,type FormEvent} from 'react'
import {supabase} from './lib/supabase'
import {PasswordInput} from './PasswordInput'
import {usernameEmail,loginEmail} from './accountIdentity'
import {supervisorPositions,isSupervisorPosition,type SupervisorPosition} from './supervisorPositions'
type School={id:string;name:string;active:boolean}
type Account={id:string;name:string;role:string;school:string;schoolId:string|null;active:boolean;position:SupervisorPosition|null}
const labels:Record<string,string>={admin:'ผู้ดูแลระบบ',director:'ผู้บริหารสถานศึกษา',supervisor:'ผู้นิเทศ',teacher:'ครูผู้รับการนิเทศ'}
// Release flag defaults to off until the production provisioning endpoint is approved and verified.
const resetRoles=new Set(['director','supervisor','teacher'])
const directCreationEnabled=import.meta.env.VITE_DIRECT_ACCOUNT_CREATION==='true'
export function AdminPanel(){
 const [access,setAccess]=useState<{account:Account;action:'disable'|'assign';schoolId:string;role:string;confirmed:boolean}|null>(null)
 function chooseAccess(account:Account,action:'disable'|'assign'){
  chooseReset(null)
  setAccess({account,action,schoolId:account.schoolId??'',role:account.role,confirmed:false})
  setError('');setNotice('')
 }
 async function saveAccess(e:FormEvent){
  e.preventDefault()
  if(!access?.confirmed||busy||loading)return
  setBusy(true);setError('');setNotice('')
  try{
   const r=await supabase.rpc('manage_school_account_access',{
    p_user_id:access.account.id,p_action:access.action,
    p_school_id:access.action==='assign'?access.schoolId:null,p_role:access.action==='assign'?access.role:null,
   })
   if(r.error?.code==='23514'){setError('บัญชีนี้มีประวัติงานนิเทศ ย้ายโรงเรียนหรือเปลี่ยนบทบาทไม่ได้ ใช้บัญชีใหม่ที่โรงเรียนหรือบทบาทใหม่แทน');return}
   if(r.error?.code==='22023'){setError('กรุณาเลือกโรงเรียนที่เปิดใช้งานและบทบาทของโรงเรียน');return}
   if(r.error||r.data!==access.account.id)throw Error('access')
   setNotice(access.action==='disable'?'ยกเลิกสิทธิ์เข้าใช้งานแล้ว ประวัติงานยังอยู่':'กำหนดสิทธิ์และเปิดใช้งานแล้ว')
   setAccess(null);setRevision(x=>x+1)
  }catch{setError('เปลี่ยนสิทธิ์ไม่สำเร็จ กรุณาตรวจสิทธิ์ผู้ดูแลระบบแล้วลองอีกครั้ง')}finally{setBusy(false)}
 }
 const [resetTarget,setResetTarget]=useState<Account|null>(null),[resetValue,setResetValue]=useState(''),[resetConfirm,setResetConfirm]=useState(false)

 const [schools,setSchools]=useState<School[]>([]),[accounts,setAccounts]=useState<Account[]>([]),[name,setName]=useState(''),[email,setEmail]=useState(''),[display,setDisplay]=useState(''),[school,setSchool]=useState(''),[role,setRole]=useState('teacher'),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0),[filter,setFilter]=useState('all'),[mode,setMode]=useState<'new'|'existing'>(directCreationEnabled?'new':'existing'),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(false)
 useEffect(()=>{let live=true;setLoading(true);setError('');async function load(){try{const [s,p,r]=await Promise.all([supabase.from('schools').select('id,name,active').order('name'),supabase.from('profiles').select('id,display_name'),supabase.from('user_roles').select('user_id,school_id,role,active,supervisor_position')]);if(s.error||p.error||r.error)throw Error('load');if(live){setSchools(s.data||[]);setAccounts((r.data||[]).map(a=>({id:a.user_id,name:p.data?.find(x=>x.id===a.user_id)?.display_name||'ไม่พบชื่อ',role:a.role,schoolId:a.school_id,school:a.school_id?s.data?.find(x=>x.id===a.school_id)?.name||'ไม่พบโรงเรียน':'ส่วนกลาง',active:a.active,position:isSupervisorPosition(a.supervisor_position)?a.supervisor_position:null})))}}catch{if(live){setSchools([]);setAccounts([]);setError('โหลดข้อมูลไม่สำเร็จ')}}finally{if(live)setLoading(false)}}void load();return()=>{live=false}},[revision])
 async function create(e:FormEvent){e.preventDefault();if(busy||loading||!name.trim())return;setBusy(true);setError('');setNotice('');try{const r=await supabase.from('schools').insert({name:name.trim()}).select('id').single();if(r.error||!r.data)throw Error('create');setName('');setNotice('เพิ่มสถานศึกษาแล้ว');setRevision(x=>x+1)}catch{setError('เพิ่มโรงเรียนไม่สำเร็จ ตรวจสอบสิทธิ์หรือการเปิดใช้ฐานข้อมูลรุ่นนี้')}finally{setBusy(false)}}
 async function provision(e:FormEvent){e.preventDefault();if(!directCreationEnabled){setError('ระบบสร้างบัญชีใหม่ยังไม่เปิดใช้งาน');setPassword('');return}if(busy||loading||!display.trim()||!school||!['director','supervisor','teacher'].includes(role)||!confirm)return;const alias=usernameEmail(email);if(!alias||password.length<12||new TextEncoder().encode(password).length>72||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){setError('กรุณาตรวจชื่อผู้ใช้และรหัสผ่านตามเงื่อนไข');return}setBusy(true);setError('');setNotice('');try{const res=await supabase.functions.invoke('create-school-user',{body:{email:alias,password,display_name:display.trim(),school_id:school,role,test_account_confirmed:confirm}});if(res.error){let detail:unknown;try{detail=await res.error.context?.json()}catch{}const code=detail&&typeof detail==='object'&&'code' in detail?detail.code:null;if(code==='link_incomplete'){setMode('existing');setError('สร้างบัญชีแล้ว แต่กำหนดสิทธิ์ไม่สำเร็จ กรุณาผูกบัญชีเดิมด้วยชื่อผู้ใช้นี้อีกครั้ง');return}setError(code==='auth_create_failed'?'สร้างบัญชีไม่สำเร็จ ชื่อผู้ใช้อาจมีบัญชีอยู่แล้ว หากมีบัญชีที่ยังไม่ผูกสิทธิ์ ให้เลือกผูกบัญชีเดิม':code==='admin_required'||code==='authentication_required'?'ไม่มีสิทธิ์สร้างบัญชี กรุณาเข้าสู่ระบบ Admin ใหม่':code==='school_unavailable'?'โรงเรียนไม่พร้อมใช้งาน':'สร้างบัญชีไม่สำเร็จ ระบบ Backend อาจยังไม่พร้อมใช้งาน');return}if(!res.data?.ok)throw Error('create');setEmail('');setDisplay('');setConfirm(false);setNotice('สร้างบัญชีและกำหนดสิทธิ์แล้ว สามารถเข้าสู่ระบบได้');setRevision(x=>x+1)}catch{setError('ไม่สามารถติดต่อระบบสร้างบัญชีได้ กรุณาตรวจสอบสถานะ Backend ก่อนลองใหม่')}finally{setPassword('');setBusy(false)}}
 async function link(e:FormEvent){e.preventDefault();if(busy||loading||!display.trim()||!school||!['director','supervisor','teacher'].includes(role))return;const alias=loginEmail(email);if(!alias){setError('กรุณาระบุชื่อผู้ใช้หรืออีเมลเดิมให้ถูกต้อง');return}setBusy(true);setError('');setNotice('');try{const r=await supabase.rpc('link_school_account_by_email',{p_email:alias,p_display_name:display.trim(),p_school_id:school,p_role:role});if(r.error?.code==='22023'){setError('ไม่พบบัญชีที่พร้อมผูกสิทธิ์ ชื่อผู้ใช้หรืออีเมลนี้อาจยังไม่มีบัญชี ยังไม่ยืนยัน หรือกำหนดสิทธิ์แล้ว');return}if(r.error||!r.data)throw Error('link');setEmail('');setDisplay('');setNotice('ผูกบัญชีและกำหนดบทบาทแล้ว');setRevision(x=>x+1)}catch{setError('ผูกบัญชีไม่สำเร็จ ตรวจสอบอีเมล การยืนยันบัญชี โรงเรียน หรือบัญชีที่มีสิทธิ์อยู่แล้ว')}finally{setBusy(false)}}
 async function savePosition(e:FormEvent<HTMLFormElement>,account:Account){
  e.preventDefault()
  const value=new FormData(e.currentTarget).get('position')
  if(busy||loading||!account.active||account.role!=='supervisor'||!isSupervisorPosition(value)||value===account.position)return
  setBusy(true);setError('');setNotice('')
  try{
   const r=await supabase.from('user_roles').update({supervisor_position:value}).eq('user_id',account.id).eq('role','supervisor').eq('active',true).select('user_id').single()
   if(r.error||r.data?.user_id!==account.id)throw Error('position')
   setNotice('กำหนดตำแหน่งผู้นิเทศแล้ว');setRevision(x=>x+1)
  }catch{setError('กำหนดตำแหน่งไม่สำเร็จ ตรวจสอบสิทธิ์และสถานะบัญชี')}finally{setBusy(false)}
 }
 function chooseReset(target:Account|null){
  setResetTarget(target);setResetValue('');setResetConfirm(false);setError('');setNotice('')
 }
 async function resetPassword(e:FormEvent){
  e.preventDefault()
  if(!resetTarget?.active||!resetRoles.has(resetTarget.role)||busy||!resetConfirm)return
  if(resetValue.length<12||new TextEncoder().encode(resetValue).length>72||!/[A-Za-z]/.test(resetValue)||!/[0-9]/.test(resetValue)){
   setError('รหัสใหม่ต้องมีอย่างน้อย 12 ตัวอักษร มีอักษรอังกฤษและตัวเลข');return
  }
  setBusy(true);setError('');setNotice('')
  try{
   const r=await supabase.functions.invoke('reset-school-password',{body:{user_id:resetTarget.id,password:resetValue,confirmed:true}})
   if(r.error||!r.data?.ok)throw Error('reset')
   setNotice('ตั้งรหัสผ่านใหม่แล้ว');setResetTarget(null)
  }catch{setError('ยังยืนยันการตั้งรหัสผ่านใหม่ไม่ได้ ตรวจสอบสิทธิ์และลองให้ผู้ใช้ตรวจการเข้าสู่ระบบก่อนทำซ้ำ')}finally{setResetValue('');setResetConfirm(false);setBusy(false)}
 }
 const disabled=loading||busy
 return <section className="mt-5 space-y-4"><div className="flex justify-between items-center gap-3"><h2 className="font-bold text-xl">สถานศึกษาและบัญชีผู้ใช้งาน</h2><button className="secondary" disabled={disabled} onClick={()=>setRevision(x=>x+1)}>รีเฟรช</button></div><p className="text-sm text-slate-600">รุ่นทดสอบ: เพิ่มเฉพาะโรงเรียนและบัญชีที่ได้รับอนุญาต ไม่ใช้ข้อมูลผู้เข้าร่วมวิจัยจริง</p>{error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="notice">{notice}</p>}{loading&&<p role="status">กำลังโหลด…</p>}
 <div className="grid gap-4 lg:grid-cols-2"><form className="metric" onSubmit={e=>void create(e)}><h3 className="font-bold">เพิ่มสถานศึกษา</h3><label htmlFor="school-name">ชื่อสถานศึกษา</label><input className="field" id="school-name" required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/><button className="primary" disabled={disabled||!name.trim()}>เพิ่มโรงเรียน</button></form>
 <form className="metric" onSubmit={e=>void (mode==='new'?provision(e):link(e))}><h3 className="font-bold">เพิ่มผู้ใช้งาน</h3><label htmlFor="account-mode">วิธีเพิ่มบัญชี</label><select className="field" id="account-mode" value={mode} disabled={disabled} onChange={e=>{setMode(directCreationEnabled&&e.target.value==='new'?'new':'existing');setPassword('');setConfirm(false);setError('');setNotice('')}}><option value="new" disabled={!directCreationEnabled}>สร้างบัญชีทดสอบใหม่</option><option value="existing">ผูกบัญชีเดิมที่ยังไม่มีสิทธิ์</option></select>{!directCreationEnabled&&<p role="status" className="text-sm text-amber-800">ระบบสร้างบัญชีใหม่ยังไม่เปิดใช้งาน ขณะนี้รองรับเฉพาะการผูกบัญชีเดิมที่มีอยู่แล้ว</p>}<p className="text-sm text-slate-600">{mode==='new'?'สร้างบัญชีด้วยชื่อผู้ใช้และรหัสผ่าน ไม่ต้องมีอีเมลจริง ระบบสร้าง User ID อัตโนมัติ':'ใช้ชื่อผู้ใช้เดิม หรืออีเมลของบัญชีเดิมที่ยืนยันแล้วและยังไม่ได้กำหนดสิทธิ์'}</p><label htmlFor="link-email">{mode==='new'?'ชื่อผู้ใช้ (Username)':'ชื่อผู้ใช้หรืออีเมลเดิม'}</label><input className="field" id="link-email" type="text" required maxLength={mode==='new'?32:254} autoCapitalize="none" autoComplete="off" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value)} disabled={disabled}/>{mode==='new'&&<><p className="text-xs text-slate-500">3–32 ตัวอักษรอังกฤษ ตัวเลข ขีดกลางหรือขีดล่าง ไม่ต้องใช้กล่องอีเมลจริง</p><label htmlFor="new-password">รหัสผ่านเริ่มต้น</label><PasswordInput className="field" id="new-password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)} disabled={disabled}/><p className="text-xs text-slate-500">อย่างน้อย 12 ตัวอักษร มีตัวอักษรอังกฤษและตัวเลข ไม่ใช้รหัสซ้ำ และส่งมอบรหัสผ่านเป็นการส่วนตัว</p></>}<label htmlFor="link-name">ชื่อที่แสดง</label><input className="field" id="link-name" required maxLength={150} value={display} onChange={e=>setDisplay(e.target.value)}/><label htmlFor="link-school">โรงเรียน</label><select className="field" id="link-school" required value={school} onChange={e=>setSchool(e.target.value)}><option value="">เลือกโรงเรียน</option>{schools.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><label htmlFor="link-role">บทบาท</label><select className="field" id="link-role" value={role} onChange={e=>setRole(e.target.value)}>{['director','supervisor','teacher'].map(r=><option key={r} value={r}>{labels[r]}</option>)}</select>{role==='supervisor'&&<p className="text-sm text-slate-600">หลังสร้างหรือผูกบัญชี ให้เลือกตำแหน่งในรายการบัญชีด้านล่าง ก่อนที่ ผอ. จะมอบหมายงานได้</p>}{mode==='new'&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirm} disabled={disabled} onChange={e=>setConfirm(e.target.checked)}/><span>ยืนยันบัญชีทดสอบที่ได้รับอนุญาต ไม่ใช้ข้อมูลผู้เข้าร่วมวิจัยจริง</span></label>}<button className="primary" disabled={disabled||!school||!display.trim()||!email.trim()||(mode==='new'&&(!confirm||password.length<12))}>{mode==='new'?'สร้างบัญชีผู้ใช้งาน':'ผูกบัญชีและกำหนดสิทธิ์'}</button></form></div>
 <article className="metric"><h3 className="font-bold">สถานศึกษา ({schools.length})</h3>{schools.map(s=><div key={s.id} className="border-b border-slate-100 pb-2"><strong>{s.name}</strong><p className="text-sm">{s.active?'เปิดใช้งาน':'ปิดใช้งาน'}</p></div>)}</article>
 <article className="metric"><h3 className="font-bold">บัญชีและบทบาท ({accounts.length})</h3><label htmlFor="school-filter">กรองตามโรงเรียน</label><select className="field" id="school-filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">ทุกโรงเรียน</option><option value="ส่วนกลาง">ส่วนกลาง</option>{schools.map(s=><option key={s.id} value={s.name}>{s.name}</option>)}</select>{accounts.filter(a=>filter==='all'||a.school===filter).map(a=><div className="border-b border-slate-100 pb-3 break-words" key={a.id}><strong>{a.name}</strong><p className="text-sm text-slate-600">{a.role==='supervisor'?(a.position?supervisorPositions[a.position]:'ผู้นิเทศ (ยังไม่กำหนดตำแหน่ง)'):labels[a.role]||a.role} · {a.school} · {a.active?'เปิดใช้งาน':'ปิดใช้งาน'}</p>{a.role==='supervisor'&&a.active&&<form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={e=>void savePosition(e,a)} key={a.position||'unassigned'}><div className="min-w-0 flex-1"><label htmlFor={'sup-pos-'+a.id} className="text-sm">ตำแหน่งผู้นิเทศ</label><select className="field" id={'sup-pos-'+a.id} name="position" required disabled={disabled} defaultValue={a.position||''}><option value="" disabled>เลือกตำแหน่ง</option>{Object.entries(supervisorPositions).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></div><button className="secondary" disabled={disabled}>บันทึกตำแหน่ง</button></form>}{a.active&&resetRoles.has(a.role)&&<button type="button" className="secondary mt-2" disabled={disabled} onClick={()=>{setAccess(null);chooseReset(a)}}>รีเซ็ตรหัสผ่าน</button>}{resetRoles.has(a.role)&&<div className="flex flex-wrap gap-2 mt-2">
 {a.active&&<button type="button" className="secondary text-red-700" disabled={disabled} onClick={()=>chooseAccess(a,'disable')}>ยกเลิกสิทธิ์เข้าใช้งาน</button>}
 <button type="button" className="secondary" disabled={disabled} onClick={()=>chooseAccess(a,'assign')}>กำหนดสิทธิ์ใหม่</button>
 </div>}
 {access?.account.id===a.id&&<form className="metric mt-2" onSubmit={e=>void saveAccess(e)} aria-label={access.action==='disable'?'ยืนยันยกเลิกสิทธิ์':'กำหนดสิทธิ์ใหม่'}>
 <h4 className="font-bold">{access.action==='disable'?'ยกเลิกสิทธิ์เข้าใช้งาน':'กำหนดโรงเรียนและบทบาทใหม่'}</h4>
 <p>{a.name} · {a.school}</p>
 {access.action==='disable'?<p className="text-sm text-slate-600">บัญชีจะเข้าใช้ระบบนิเทศไม่ได้ แต่บัญชีและประวัติจะไม่ถูกลบ ถ้ามีงานค้าง ให้ ผอ. ตรวจรายการที่มอบหมาย</p>:<>
 <p className="text-sm text-slate-600">เปลี่ยนโรงเรียนหรือบทบาทได้เฉพาะบัญชีที่ยังไม่มีประวัติงานนิเทศ บัญชีเดิมที่มีประวัติเปิดกลับด้วยสิทธิ์เดิมได้</p>
 <label htmlFor="manage-access-school">โรงเรียนที่กำหนด</label><select className="field" id="manage-access-school" required value={access.schoolId} disabled={disabled} onChange={e=>setAccess({...access,schoolId:e.target.value,confirmed:false})}><option value="">เลือกโรงเรียน</option>{schools.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
 <label htmlFor="manage-access-role">บทบาทที่กำหนด</label><select className="field" id="manage-access-role" value={access.role} disabled={disabled} onChange={e=>setAccess({...access,role:e.target.value,confirmed:false})}>{['teacher','supervisor','director'].map(r=><option key={r} value={r}>{labels[r]}</option>)}</select></>}
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={access.confirmed} disabled={disabled} onChange={e=>setAccess({...access,confirmed:e.target.checked})}/>ยืนยันว่าตรวจสอบบัญชีและสิทธิ์ที่จะเปลี่ยนแล้ว</label>
 <div className="flex flex-wrap gap-2"><button className="primary" disabled={disabled||!access.confirmed||(access.action==='assign'&&!access.schoolId)}>บันทึกการเปลี่ยนสิทธิ์</button><button type="button" className="secondary" disabled={busy} onClick={()=>setAccess(null)}>ยกเลิก</button></div>
 </form>}
 {resetTarget?.id===a.id&&<form className="metric" onSubmit={e=>void resetPassword(e)} aria-labelledby="reset-password-title"><h3 id="reset-password-title" className="font-bold">ตั้งรหัสผ่านใหม่</h3><p className="break-words">บัญชี: <strong>{resetTarget.name}</strong> · {resetTarget.school}</p><label htmlFor="reset-password">รหัสผ่านใหม่</label><PasswordInput id="reset-password" className="field" autoComplete="new-password" required minLength={12} maxLength={72} value={resetValue} disabled={busy} onChange={e=>setResetValue(e.target.value)}/><p className="text-sm text-slate-600">อย่างน้อย 12 ตัวอักษร มีอักษรอังกฤษและตัวเลข แจ้งรหัสใหม่ให้เจ้าของบัญชีเป็นการส่วนตัว</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={resetConfirm} disabled={busy} onChange={e=>setResetConfirm(e.target.checked)}/>ยืนยันว่ากำลังเปลี่ยนรหัสผ่านของบัญชีนี้</label><div className="flex flex-wrap gap-2"><button type="submit" className="primary" disabled={busy||!resetConfirm||resetValue.length<12}>ยืนยันตั้งรหัสผ่านใหม่</button><button type="button" className="secondary" disabled={busy} onClick={()=>chooseReset(null)}>ยกเลิก</button></div></form>}</div>)}</article>
 </section>
}
