import {useEffect,useState,type ComponentPropsWithoutRef} from 'react'

type Props=Omit<ComponentPropsWithoutRef<'input'>,'type'> & {id:string}
export function PasswordInput({id,value,disabled,...props}:Props){
 const [visible,setVisible]=useState(false)
 useEffect(()=>{if(value==='')setVisible(false)},[value])
 return <div className="flex min-w-0 items-center gap-2">
  <input {...props} className={`${props.className??''} min-w-0 flex-1`} id={id} value={value} disabled={disabled} type={visible?'text':'password'} spellCheck={false} autoCapitalize="none"/>
  <button type="button" className="secondary shrink-0" aria-controls={id} disabled={disabled} onClick={()=>setVisible(x=>!x)}>{visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน'}</button>
 </div>
}
