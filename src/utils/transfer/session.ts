import { TEACHING_WEEK_MAX } from '../../config/teachingOfferings'
import { integer, text } from './fields'

export const sessionFields = {
  weekday: integer(['星期（1 至 7）', 'Weekday'], 1, 7),
  start_week: integer(['开始周', 'First week'], 1, TEACHING_WEEK_MAX),
  end_week: integer(['结束周', 'Last week'], 1, TEACHING_WEEK_MAX),
  start_minute: integer(['开始分钟（从零点起）', 'Start minute'], 0, 1439),
  end_minute: integer(['结束分钟（从零点起）', 'End minute'], 1, 1440),
  location: text(['地点', 'Location']),
}
export function validSession(row: { start_week: number; end_week: number; start_minute: number; end_minute: number }) {
  return row.start_week <= row.end_week && row.start_minute < row.end_minute
}
