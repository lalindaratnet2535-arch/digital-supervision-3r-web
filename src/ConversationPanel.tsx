import {useEffect,useState,type FormEvent} from 'react'
import {supabase} from './lib/supabase'
import type {Role} from './roles'
type Message={id:string;sender_id:string;body:string;created_at:string}
type Notification={id:string;title:string;read_at:string|null;created_at:string}
const fmt=(value:string)=>new Date(value).toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'})
export function ConversationPanel({assignmentId,role,writable}:{assignmentId:string;role:Role;writable:boolean}){
 const [messages,setMessages]=useState<Message[]>([]),[notifications,setNotifications]=useState<Notification[]>([]),[uid,setUid]=useState(''),[body,setBody]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[actionError,setActionError]=useState(''),[revision,setRevision]=useState(0)
 const [reflect,setReflect]=useState(''),[advice,setAdvice]=useState(''),[sent,setSent]=useState('')
 const canChat=role==='teacher'||role==='supervisor'
 const reviewer=role==='supervisor'
 const outgoing=reviewer?[reflect.trim()&&'สะท้อนผลการสอน\n'+reflect.trim(),advice.trim()&&'ข้อเสนอแนะเพื่อพัฒนา\n'+advice.trim()].filter(Boolean).join('\n\n'):body.trim()

 useEffect(()=>{let live=true,running=false;async function load(){if(running)return;running=true;try{
 const identity=await supabase.auth.getUser();if(identity.error||!identity.data.user)throw Error('auth')
 const userId=identity.data.user.id
 const [m,n]=await Promise.all([canChat?supabase.from('messages').select('id,sender_id,body,created_at').eq('assignment_id',assignmentId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100):Promise.resolve({data:[],error:null}),supabase.from('notifications').select('id,title,read_at,created_at').eq('assignment_id',assignmentId).eq('recipient_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50)])
 if(m.error||n.error)throw Error('load')
 if(live){setUid(userId);setMessages((m.data||[]).slice().reverse());setNotifications(n.data||[]);setError('')}
 }catch{if(live){setUid('');setMessages([]);setNotifications([]);setError('ไม่สามารถโหลดข้อความหรือการแจ้งเตือนได้')}}finally{running=false;if(live)setLoading(false)}}
 void load();const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load()},10000);const onFocus=()=>void load();window.addEventListener('focus',onFocus);return()=>{live=false;window.clearInterval(timer);window.removeEventListener('focus',onFocus)}},[assignmentId,canChat,revision])
 async function send(e:FormEvent){e.preventDefault();if(!canChat||!writable||!uid||busy||!outgoing||outgoing.length>10000)return;setBusy(true);setActionError('');setSent('');try{const r=await supabase.from('messages').insert({assignment_id:assignmentId,body:outgoing}).select('id').single();if(r.error||!r.data)throw Error('send');setBody('');setReflect('');setAdvice('');setSent(reviewer?'ส่งข้อเสนอแนะให้ผู้รับการนิเทศแล้ว':'ส่งข้อความแล้ว');setRevision(x=>x+1)}catch{setActionError('ส่งข้อความไม่สำเร็จ ตรวจสอบสิทธิ์และสถานะรอบนิเทศ')}finally{setBusy(false)}}
 async function mark(id:string){if(!uid||busy)return;setBusy(true);setActionError('');try{const r=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('assignment_id',assignmentId).eq('recipient_id',uid).is('read_at',null).select('id').single();if(r.error||!r.data)throw Error('mark');setRevision(x=>x+1)}catch{setActionError('อัปเดตการแจ้งเตือนไม่สำเร็จ')}finally{setBusy(false)}}
 return <section className="space-y-4 min-w-0 border-t border-slate-200 pt-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">สะท้อนผล ข้อเสนอแนะ และการตอบกลับ</h3><button type="button" className="secondary" disabled={busy} onClick={()=>setRevision(x=>x+1)}>รีเฟรช</button></div><p className="text-xs text-slate-600">ข้อความอัปเดตอัตโนมัติระหว่างเปิดหน้านี้ ใช้ช่องนี้พูดคุยเกี่ยวกับงานนิเทศรายการนี้</p>{loading&&<p role="status">กำลังโหลด…</p>}{error&&<p className="error" role="alert">{error}</p>}{actionError&&<p className="error" role="alert">{actionError}</p>}{sent&&<p className="notice" role="status">{sent}</p>}
 {canChat&&<section className="space-y-3"><h4 className="font-semibold">สนทนาระหว่างครูและผู้นิเทศ</h4><p className="text-xs text-slate-500">แสดงข้อความล่าสุดไม่เกิน 100 รายการ เฉพาะครูและผู้นิเทศที่ได้รับมอบหมาย</p><div className="space-y-3 max-h-[55dvh] overflow-y-auto rounded-xl bg-slate-50 p-3" aria-label="ข้อความสนทนา">{!loading&&!messages.length&&!error&&<p className="text-sm text-slate-500">ยังไม่มีข้อความ</p>}{messages.map(m=><div key={m.id} className={'flex '+(m.sender_id===uid?'justify-end':'justify-start')}><article className={'max-w-[92%] min-w-0 rounded-xl p-3 '+(m.sender_id===uid?'bg-blue-100':'bg-white border border-slate-200')}><p className="text-xs font-semibold">{m.sender_id===uid?'คุณ':role==='teacher'?'ผู้นิเทศ':'ครูผู้รับการนิเทศ'}</p><p className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.body}</p><p className="text-xs text-slate-600 mt-1">{fmt(m.created_at)}</p></article></div>)}</div>{writable?<form className="space-y-2" onSubmit={e=>void send(e)}>
 <h5 className="font-semibold text-sm">{reviewer?'ช่องส่งข้อเสนอแนะของผู้นิเทศ':'ช่องตอบกลับของผู้รับการนิเทศ'}</h5>
 {reviewer?<><p className="text-xs text-slate-600">กรอกอย่างน้อยหนึ่งช่อง ครูจะเห็นในงานนิเทศนี้และในหน้าหลัก โดยไม่ต้องรอผลประเมิน</p>
 <label htmlFor={'reflection-'+assignmentId} className="block font-medium text-sm">สะท้อนผลการสอน</label>
 <textarea id={'reflection-'+assignmentId} className="field" rows={3} maxLength={4800} value={reflect} onChange={e=>setReflect(e.target.value)} placeholder="สิ่งที่สังเกตเห็นและจุดเด่นจากการสอน"/>
 <label htmlFor={'advice-'+assignmentId} className="block font-medium text-sm">ข้อเสนอแนะเพื่อพัฒนา</label>
 <textarea id={'advice-'+assignmentId} className="field" rows={3} maxLength={4800} value={advice} onChange={e=>setAdvice(e.target.value)} placeholder="สิ่งที่ควรปรับและแนวทางที่ครูนำไปลองใช้ได้"/>
 </>:<>
 <label htmlFor={'chat-'+assignmentId} className="block font-medium text-sm">ข้อความ</label>
 <textarea id={'chat-'+assignmentId} className="field" rows={3} required maxLength={10000} value={body} onChange={e=>setBody(e.target.value)} placeholder="พิมพ์ตอบผู้นิเทศ"/>
 </>}
 <button className="primary w-full" disabled={busy||!uid||!outgoing}>{reviewer?'ส่งข้อเสนอแนะถึงครู':'ส่งข้อความ'}</button>
 </form>:<p className="text-sm text-slate-600">อ่านข้อความย้อนหลังได้ แต่ส่งข้อความเพิ่มไม่ได้ในสถานะนี้</p>}</section>}
 <section className="space-y-3"><h4 className="font-semibold">แจ้งเตือนของฉัน ({notifications.filter(n=>!n.read_at).length} ยังไม่อ่านใน 50 รายการล่าสุด)</h4>{!loading&&!notifications.length&&!error&&<p className="text-sm text-slate-500">ยังไม่มีการแจ้งเตือนสำหรับงานนี้</p>}{notifications.map(n=><article key={n.id} className="rounded-lg border border-slate-200 p-3 space-y-2"><p className="font-medium break-words">{n.title}</p><p className="text-xs text-slate-500">{fmt(n.created_at)} · {n.read_at?'อ่านแล้ว':'ยังไม่อ่าน'}</p>{!n.read_at&&<button type="button" className="secondary" disabled={busy||!uid} onClick={()=>void mark(n.id)}>ทำเครื่องหมายว่าอ่านแล้ว</button>}</article>)}</section>
 </section>
}
