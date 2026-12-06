export type Role = 'admin'|'director'|'supervisor'|'teacher'
export type Metric = {label:string;table:string}
export const roleConfig: Record<Role,{title:string;description:string;metrics:Metric[];planned:string[]}> = {
 admin:{title:'ผู้ดูแลระบบ',description:'ภาพรวมบัญชี โรงเรียน และการตรวจสอบระบบ',metrics:[{label:'สถานศึกษา',table:'schools'},{label:'บัญชีผู้ใช้งาน',table:'profiles'},{label:'บันทึกการดำเนินงาน',table:'audit_logs'}],planned:['จัดการบัญชีและสิทธิ์','ตั้งค่าโรงเรียน']},
 director:{title:'ผู้บริหารสถานศึกษา',description:'ติดตามการนิเทศและผลการพัฒนาภายในโรงเรียน',metrics:[{label:'รอบการนิเทศ',table:'supervision_cycles'},{label:'งานนิเทศ',table:'supervision_assignments'},{label:'ผลประเมินที่มองเห็นได้',table:'assessments'}],planned:['วางแผนการนิเทศ','รายงานพัฒนาการ']},
 supervisor:{title:'ผู้นิเทศ',description:'ติดตามงานที่ได้รับมอบหมายและสะท้อนผลการสอน',metrics:[{label:'งานนิเทศที่เข้าถึงได้',table:'supervision_assignments'},{label:'แผนการจัดการเรียนรู้',table:'lesson_plans'},{label:'วิดีโอการสอน',table:'teaching_videos'}],planned:['ตรวจแผนการสอน','ประเมินและให้ข้อเสนอแนะ','สนทนา']},
 teacher:{title:'ครูผู้รับการนิเทศ',description:'พื้นที่การเรียนรู้และพัฒนาการจัดการเรียนรู้ของตนเอง',metrics:[{label:'งานนิเทศของฉัน',table:'supervision_assignments'},{label:'แผนการจัดการเรียนรู้',table:'lesson_plans'},{label:'บันทึกการสะท้อนคิด',table:'reflections'}],planned:['ส่งแผนและคลิปการสอน','สะท้อนคิด','ติดตามข้อเสนอแนะ']}
}
export function isRole(value:unknown):value is Role {return typeof value==='string'&&Object.prototype.hasOwnProperty.call(roleConfig,value)}
