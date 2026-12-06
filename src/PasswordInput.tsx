import {useEffect,useState,type ComponentPropsWithoutRef} from 'react'

type Props=Omit<ComponentPropsWithoutRef<'input'>,'type'> & {id:string}
export function PasswordInput({id,value,disabled,...props}:Props){
 const [visible,setVisible]=useState(false)
 useEffect(()=>{if(value==='')setVisible(false)},[value])
 return <div className="password-field">
  <input {...props} className={`${props.className??''}`} id={id} value={value} disabled={disabled} type={visible?'text':'password'} spellCheck={false} autoCapitalize="none"/>
  <button type="button" className="password-toggle" aria-controls={id} aria-label={visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน'} disabled={disabled} onClick={()=>setVisible(x=>!x)}>
   <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {visible?<><path d="M3 3l18 18"/><path d="M10.6 10.7a2 2 0 0 0 2.7 2.7M9.8 5.2A10.4 10.4 0 0 1 12 5c5.4 0 9 5 9 7a11.2 11.2 0 0 1-2.4 3.4M6.2 6.3C4.2 7.9 3 10.2 3 12c0 2 3.6 7 9 7 1.6 0 3.1-.4 4.3-1.1"/></>:<><path d="M3 12s3.6-7 9-7 9 7 9 7-3.6 7-9 7-9-7-9-7Z"/><circle cx="12" cy="12" r="2.5"/></>}
   </svg>
  </button>
 </div>
}
