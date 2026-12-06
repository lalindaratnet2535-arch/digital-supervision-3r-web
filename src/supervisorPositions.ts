export const supervisorPositions = {
 academic_head:'หัวหน้างานวิชาการ',
 subject_head:'หัวหน้ากลุ่มสาระการเรียนรู้'
} as const
export type SupervisorPosition = keyof typeof supervisorPositions
export function isSupervisorPosition(value:unknown):value is SupervisorPosition {
 return value==='academic_head'||value==='subject_head'
}
