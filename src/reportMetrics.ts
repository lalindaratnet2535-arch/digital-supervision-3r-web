import type {SupabaseClient} from '@supabase/supabase-js'
import type {Role} from './roles'
type Filter={column:string;value:string|boolean}
export type ReportMetric={id:string;label:string;table:string;filters:Filter[]}
export type ReportGroup={title:string;note:string;metrics:ReportMetric[]}
const metric=(id:string,label:string,table:string,filters:Filter[]=[]):ReportMetric=>({id,label,table,filters})
const status=(id:string,label:string,table:string,value:string)=>metric(id,label,table,[{column:'status',value}])
const account=(role:string,label:string)=>metric('account-'+role,label,'user_roles',[{column:'role',value:role},{column:'active',value:true}])
export function reportGroups(role:Role):ReportGroup[]{
 if(role==='admin')return [
 {title:'สถานศึกษาและบัญชี',note:'จำนวนรายการในระบบ ไม่ใช่จำนวนกลุ่มตัวอย่างงานวิจัย',metrics:[metric('school-active','โรงเรียนเปิดใช้งาน','schools',[{column:'active',value:true}]),metric('school-inactive','โรงเรียนปิดใช้งาน','schools',[{column:'active',value:false}]),account('admin','ผู้ดูแลระบบ'),account('director','ผู้บริหารสถานศึกษา'),account('supervisor','ผู้นิเทศ'),account('teacher','ครูผู้รับการนิเทศ'),metric('inactive','บัญชีที่ปิดใช้งาน','user_roles',[{column:'active',value:false}])]}]
 const groups:ReportGroup[]=[
 {title:'สถานะงานนิเทศ',note:'นับงานที่มองเห็นตามสิทธิ์ ไม่ใช่จำนวนครูที่ไม่ซ้ำกัน',metrics:[status('assigned','มอบหมายแล้ว','supervision_assignments','assigned'),status('in-progress','กำลังดำเนินการ','supervision_assignments','in_progress'),status('completed','เสร็จสิ้น','supervision_assignments','completed')]},
 {title:'หลักฐานและการสะท้อนคิด',note:'นับรายการที่ส่งแล้ว ไม่ใช่สัดส่วนครูที่ส่งครบ',metrics:[status('plan','แผนการสอนที่ส่งแล้ว','lesson_plans','submitted'),status('video','คลิปการสอนที่ส่งแล้ว','teaching_videos','submitted'),status('reflection','บันทึกสะท้อนคิดที่ส่งแล้ว','reflections','submitted')]},
 {title:'ผลประเมินและแผนพัฒนา',note:'นับเฉพาะผลประเมินที่เผยแพร่และสถานะแผนที่เข้าถึงได้ ไม่ใช่คะแนนหรือหลักฐานว่าสมรรถนะเพิ่มขึ้น',metrics:[status('published','ผลประเมินที่เผยแพร่แล้ว','assessments','published'),status('idp-planned','เป้าหมายที่วางแผน','development_plans','planned'),status('idp-progress','เป้าหมายกำลังพัฒนา','development_plans','in_progress'),status('idp-completed','เป้าหมายเสร็จสิ้น','development_plans','completed')]}]
 if(role==='teacher')groups.push({title:'ฉบับร่างของฉัน',note:'รายการที่ยังไม่ส่งในงานที่มีสิทธิ์',metrics:[status('draft-plan','แผนการสอนฉบับร่าง','lesson_plans','draft'),status('draft-video','วิดีโอฉบับร่าง','teaching_videos','draft'),status('draft-reflection','บันทึกสะท้อนคิดฉบับร่าง','reflections','draft')]})
 if(role==='supervisor')groups.push({title:'แบบประเมินฉบับร่าง',note:'นับฉบับร่างที่ตนมีสิทธิ์ ไม่ใช่ผลประเมินที่เผยแพร่',metrics:[status('draft-assessment','แบบประเมินฉบับร่าง','assessments','draft')]})
 return groups
}
export async function readReport(client:SupabaseClient,role:Role):Promise<Record<string,number|null>>{
 const specs=reportGroups(role).flatMap(g=>g.metrics)
 const entries=await Promise.all(specs.map(async spec=>{
  try{let q=client.from(spec.table).select('id',{count:'exact',head:true})
   for(const f of spec.filters)q=q.eq(f.column,f.value)
   const r=await q
   return [spec.id,r.error||r.count===null?null:r.count] as const
  }catch{return [spec.id,null] as const}
 }))
 return Object.fromEntries(entries)
}
