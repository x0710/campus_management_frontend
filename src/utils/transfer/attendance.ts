import { queryCourseAttendanceSheet, updateCourseAttendanceMarks } from '../../api/courseAttendance'
import type { AttendanceStudentMark } from '../../api/types/courseAttendance'
import { ATTENDANCE_MARK_BATCH_MAX, ATTENDANCE_MARK_OPTIONS } from '../../config/courseAttendance'
import { allPages, type Current } from './exportRows'
import { choice, integer } from './fields'
import { defineImport, inScope } from './workbook'

export function attendanceTransfer(session: number, week: number) {
  const rows = allPages(async p => (await queryCourseAttendanceSheet(session, week, p, true)).students)
  const save = (students: AttendanceStudentMark[]) => updateCourseAttendanceMarks(session, week, { students })
  const spec = defineImport(['考勤登记', 'Attendance'], {
    student_id: integer(['学生 ID', 'Student ID']), mark: choice(['出勤状态', 'Mark'], ATTENDANCE_MARK_OPTIONS),
  }, row => save([row]), {
    unique: ['student_id'], batch: { size: ATTENDANCE_MARK_BATCH_MAX, save },
    warning: [`将更新时段 #${session} 第 ${week} 周名单中对应学生的出勤状态。`, `Updates marks for session #${session}, week ${week}.`],
  })
  return {
    rows, fields: { ...spec.fields, student_no: '学号', name: '姓名', updated_at: '更新时间' },
    spec: {
      ...spec,
      prepare: async (current: Current) => inScope(spec, 'student_id', new Set((await rows(current)).map(s => s.student_id))),
    },
  }
}
