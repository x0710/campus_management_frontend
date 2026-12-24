/**
 * 根据组织成员范围构造学生查询（前端过滤 + 分页）。
 *
 * 用途：/api/students 不支持按组织或用户 ID 过滤，资料端「组织树 + 学生名单」场景
 * 需要先拉取全部学生（分页结果走会话缓存），再按组织成员、关键词与学籍状态过滤，
 * 最后按请求页码切片，保证总数与翻页一致。
 */
import { listAllStudents } from '../api/students'
import type { PaginatedResponse } from '../api/types/common'
import type { StudentInfo, StudentQuery } from '../api/types/students'

/**
 * 构造按组织成员过滤的学生查询函数。
 * @param scopeUids 组织成员用户 ID（必填；为空时直接返回空结果，不触发全量拉取）
 * @returns 类型：(query: StudentQuery, force?: boolean) => Promise<PaginatedResponse<StudentInfo>>
 */
export function createScopedStudentQuery(scopeUids: number[]) {
  const uidSet = new Set(scopeUids)
  return async (query: StudentQuery, force?: boolean): Promise<PaginatedResponse<StudentInfo>> => {
    const page = query.page ?? 1
    const pageSize = query.page_size ?? 20
    if (uidSet.size === 0) {
      return { data: [], page, page_size: pageSize, total: 0, total_pages: 0 }
    }
    const all = await listAllStudents(force)
    const keyword = query.keyword?.trim().toLowerCase()
    const filtered = all.filter(
      (student) =>
        uidSet.has(student.user_id) &&
        (query.status ? student.status === query.status : true) &&
        (keyword
          ? student.student_no.toLowerCase().includes(keyword) ||
            (student.name?.toLowerCase().includes(keyword) ?? false)
          : true),
    )
    const start = (page - 1) * pageSize
    return {
      data: filtered.slice(start, start + pageSize),
      page,
      page_size: pageSize,
      total: filtered.length,
      total_pages: Math.ceil(filtered.length / pageSize),
    }
  }
}
