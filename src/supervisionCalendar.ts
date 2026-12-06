import type {SupabaseClient} from '@supabase/supabase-js'

export type CalendarCycle={id:string;title:string;starts_on:string;ends_on:string;status:'planned'|'active'|'closed'}
const MONTH=/^(20[0-9]{2})-(0[1-9]|1[0-2])$/
function calendarMonth(now=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit'}).formatToParts(now)
  .reduce<Record<string,string>>((parts,part)=>({...parts,[part.type]:part.value}),{})
}
export function currentCalendarMonth(now=new Date()){
 const parts=calendarMonth(now)
 return parts.year+'-'+parts.month
}
export function monthBounds(month:string){
 if(!MONTH.test(month))throw Error('invalid_month')
 const [year,m]=month.split('-').map(Number)
 const day=new Date(Date.UTC(year,m,0)).getUTCDate()
 return {start:month+'-01',end:month+'-'+day}
}
export function offsetMonth(month:string,step:number){
 if(!MONTH.test(month))throw Error('invalid_month')
 const [year,m]=month.split('-').map(Number)
 const next=new Date(Date.UTC(year,m-1+step,1)).toISOString().slice(0,7)
 return MONTH.test(next)?next:month
}
export async function readCalendar(client:SupabaseClient,month:string):Promise<CalendarCycle[]>{
 const {start,end}=monthBounds(month)
 const all:CalendarCycle[]=[]
 for(let offset=0;offset<=500;offset+=100){
  const r=await client.from('supervision_cycles').select('id,title,starts_on,ends_on,status').lte('starts_on',end).gte('ends_on',start).order('starts_on').order('id').range(offset,Math.min(offset+99,500))
  if(r.error)throw Error('calendar_unavailable')
  const rows=(r.data??[]) as CalendarCycle[]
  all.push(...rows)
  if(all.length>500)throw Error('calendar_limit')
  if(rows.length<100)return all
 }
 return all
}
