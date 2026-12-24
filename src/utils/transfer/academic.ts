import { createCourse } from '../../api/courses'
import { createEvent } from '../../api/calendars'
import { createRecord } from '../../api/records'
import { createRewarding } from '../../api/rewardings'
import { createScore } from '../../api/examinations'
import { createAnnouncement } from '../../api/announcements'
import { publishCourseAssignment } from '../../api/courseAssignments'
import { createCourseOffering } from '../../api/courseOfferings'
import { ANNOUNCEMENT_PRIORITIES, ANNOUNCEMENT_TYPES } from '../../config/announcement'
import { COURSE_TYPE_OPTIONS, COURSE_CODE_MAX_LENGTH, COURSE_NAME_MAX_LENGTH, COURSE_CREDIT_MAX, COURSE_SCORE_MAX } from '../../config/course'
import { EXAM_TYPE_ORDER } from '../../config/examination'
import { RECORD_NATURE_ORDER, RECORD_CONTENT_MAX_LENGTH } from '../../config/studentRecords'
import { REWARDING_PROJECT_MAX_LENGTH, REWARDING_AMOUNT_MAX_YUAN } from '../../config/rewarding'
import { sessionFields, validSession } from './session'
import { TEACHING_CAPACITY_MAX } from '../../config/teachingOfferings'
import { bool, choice, date, decimal, integer, optional, text, timestamp, unix } from './fields'
import { defineImport, type Field } from './workbook'

const uid = integer(['学生用户 ID', 'Student user ID'])
const semester = text(['学期', 'Semester'])
const courseId = integer(['课程 ID', 'Course ID'])
export const courses = defineImport(['课程', 'Courses'], {
  course_code: optional(text(['课程代码', 'Course code'], COURSE_CODE_MAX_LENGTH)),
  course_name: text(['课程名称', 'Course name'], COURSE_NAME_MAX_LENGTH),
  course_type: choice(['课程类型', 'Course type'], COURSE_TYPE_OPTIONS),
  credit: decimal(['学分', 'Credits'], COURSE_CREDIT_MAX),
  pass_score: optional(decimal(['及格分', 'Pass score'], COURSE_SCORE_MAX)),
}, createCourse, { unique: ['course_code'] })

const amount: Field<number> = {
  label: ['金额（元）', 'Amount (CNY)'], hint: '0.00 – 99999999.99',
  parse(s, tr) {
    if (!/^\d+(\.\d{1,2})?$/.test(s) || Number(s) > REWARDING_AMOUNT_MAX_YUAN) throw new Error(tr('请输入有效金额，最多两位小数', 'Enter a valid amount with up to two decimals'))
    return Math.round(Number(s) * 100)
  },
  format: value => (Number(value) / 100).toFixed(2),
}
export const rewards = defineImport(['奖助记录', 'Awards'], {
  uid, project: text(['项目名称', 'Project'], REWARDING_PROJECT_MAX_LENGTH), amount_cents: amount,
}, createRewarding)

export const records = defineImport(['日常记录', 'Daily records'], {
  user_id: uid, nature: choice(['记录性质', 'Nature'], RECORD_NATURE_ORDER),
  occurred_at: timestamp(['发生时间', 'Occurred at']),
  content: text(['记录内容', 'Content'], RECORD_CONTENT_MAX_LENGTH),
}, createRecord)

export const calendar = defineImport(['校历事件', 'Calendar events'], {
  title: text(['标题', 'Title'], 100), event_type: choice(['类型', 'Type'], ['holiday', 'exam', 'activity', 'other']),
  start_date: date(['开始日期', 'Start date']), end_date: date(['结束日期', 'End date']),
  description: optional(text(['说明', 'Description'])),
}, row => createEvent({ ...row, start_date: new Date(row.start_date + 'T00:00:00').toISOString(),
  end_date: new Date(row.end_date + 'T00:00:00').toISOString() }), {
  check(row, tr) {
    if (row.end_date < row.start_date) throw new Error(tr('结束日期不能早于开始日期', 'End precedes start'))
  },
})

export const scores = defineImport(['学生成绩', 'Scores'], {
  uid, course_id: courseId, semester, score: decimal(['分数', 'Score'], COURSE_SCORE_MAX),
  is_pass: bool(['是否通过', 'Passed']), exam_type: choice(['考试类型', 'Exam type'], EXAM_TYPE_ORDER),
  remark: optional(text(['备注', 'Remark'])),
}, row => createScore({ ...row, remark: row.remark ?? '' }), { unique: ['uid', 'course_id', 'semester'] })

const orgIds: Field<number[]> = {
  label: ['可见组织 ID', 'Visible organization IDs'], hint: '1,2,3',
  parse(value, tr) {
    return [...new Set(value.split(/[,，]/).map(id => integer(this.label).parse(id.trim(), tr)))]
  },
}
export const announcements = defineImport(['公告', 'Announcements'], {
  title: text(['标题', 'Title'], 200), content: text(['正文', 'Content']),
  e_type: choice(['类型', 'Type'], ANNOUNCEMENT_TYPES), priority: choice(['等级', 'Priority'], ANNOUNCEMENT_PRIORITIES),
  org_id: orgIds, expire_time: optional(timestamp(['过期时间', 'Expires at'])),
}, row => createAnnouncement({ ...row, expire_time: row.expire_time ?? null }), {
  warning: ['确认后将直接发布到指定组织，请核对可见范围。', 'Confirmation publishes to the listed organizations. Check the audience first.'],
})
export function assignments(offeringId: number) {
  return defineImport(['课程作业', 'Assignments'], {
    title: text(['标题', 'Title']), instructions: text(['作业说明', 'Instructions']), due_at: unix(['截止时间', 'Due at']),
  }, row => publishCourseAssignment(offeringId, row), {
    warning: [`将向教学班 #${offeringId} 发布作业并发送通知。`, `Publishes and notifies offering #${offeringId}.`],
    check(row, tr) {
      if (row.due_at <= Date.now() / 1000) throw new Error(tr('截止时间须晚于当前时间', 'Deadline must be in the future'))
    },
  })
}
export const offerings = defineImport(['教学班草稿', 'Course offering drafts'], {
  course_id: courseId, teacher_id: integer(['教师 ID', 'Teacher ID']), semester,
  capacity: integer(['容量', 'Capacity'], 1, TEACHING_CAPACITY_MAX),
  selection_start_at: unix(['选课开始时间', 'Selection opens']), selection_end_at: unix(['选课结束时间', 'Selection closes']),
  ...sessionFields,
}, ({ course_id, teacher_id, semester, capacity, selection_start_at, selection_end_at, ...session }) =>
  createCourseOffering({ course_id, teacher_id, semester, capacity, selection_start_at, selection_end_at, sessions: [session] }), {
  warning: ['一行新建一个单时段教学班草稿，其他时段可在草稿内补充。', 'Each row creates one draft with a single session. Edit the draft to add sessions.'],
  check(row, tr) {
    if (!validSession(row) || row.selection_end_at <= row.selection_start_at) throw new Error(tr('教学周或时间范围无效', 'Invalid week or time range'))
  },
})
