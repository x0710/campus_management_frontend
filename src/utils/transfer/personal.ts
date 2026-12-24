import { createRepair } from '../../api/repairs'
import { createLearningSchedule, createLearningTask } from '../../api/learning'
import { createFeedback } from '../../api/feedbacks'
import { REPAIR_TITLE_MAX_LENGTH, REPAIR_LOCATION_MAX_LENGTH, REPAIR_DESCRIPTION_MAX_LENGTH } from '../../config/repairs'
import { LEARNING_TASK_KINDS, LEARNING_TASK_NOTES_MAX_LENGTH } from '../../config/learning'
import { FEEDBACK_CATEGORY_ORDER, FEEDBACK_TITLE_MAX_LENGTH, FEEDBACK_CONTENT_MAX_LENGTH, FEEDBACK_CONTACT_MAX_LENGTH } from '../../config/feedback'
import { sessionFields, validSession } from './session'
import { bool, choice, date, optional, text, unix } from './fields'
import { defineImport } from './workbook'

export const repairs = defineImport(['宿舍报修', 'Repairs'], {
  title: text(['工单标题', 'Title'], REPAIR_TITLE_MAX_LENGTH),
  location: text(['报修位置', 'Location'], REPAIR_LOCATION_MAX_LENGTH),
  description: text(['故障描述', 'Description'], REPAIR_DESCRIPTION_MAX_LENGTH),
}, createRepair)
export const feedback = defineImport(['意见反馈', 'Feedback'], {
  category: choice(['分类', 'Category'], FEEDBACK_CATEGORY_ORDER),
  title: text(['标题', 'Title'], FEEDBACK_TITLE_MAX_LENGTH), content: text(['内容', 'Content'], FEEDBACK_CONTENT_MAX_LENGTH),
  contact: optional(text(['联系方式', 'Contact'], FEEDBACK_CONTACT_MAX_LENGTH)),
}, createFeedback)
export const tasks = defineImport(['学习任务', 'Learning tasks'], {
  title: text(['任务名称', 'Task']), course_name: text(['课程名称', 'Course']),
  kind: choice(['任务类型', 'Kind'], LEARNING_TASK_KINDS), due_at: unix(['截止时间', 'Due at']),
  completed: bool(['已完成', 'Completed']), notes: optional(text(['备注', 'Notes'], LEARNING_TASK_NOTES_MAX_LENGTH)),
}, row => createLearningTask({ ...row, notes: row.notes ?? '' }))
export const schedules = defineImport(['学习安排', 'Study schedule'], {
  semester: text(['学期', 'Semester']), course_name: text(['课程名称', 'Course']), term_start: date(['首周周一', 'First Monday']),
  week_pattern: choice(['单双周', 'Week pattern'], ['all', 'odd', 'even']), ...sessionFields,
}, createLearningSchedule, {
  check(row, tr) {
    if (new Date(row.term_start).getUTCDay() !== 1 || !validSession(row)) throw new Error(tr('学期开始须为周一，检查周次和时间范围', 'Check first Monday, weeks and times'))
  },
})
