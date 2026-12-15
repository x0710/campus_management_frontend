/**
 * 学生信息模块类型定义。
 *
 * 对应后端 campus-student：
 *   GET /api/students       分页查询学生（权限 student.read）
 *   GET /api/students/{no}  按学号查询学生详情（本人无需权限，他人需 student.read + 数据范围）
 *
 * 供 api/students.ts 的请求函数与各视图复用；DateTime 统一使用 RFC3339 字符串。
 */
import type { PageQuery, CreatedDateQuery } from './common'

/** 学生学习状态（后端 serde 序列化为 snake_case） */
export type StudentStatus =
  | 'enrolled'
  | 'graduated'
  | 'suspended'
  | 'withdrawn'
  | 'retained'
  | 'dropped_out'
  | 'transferred'
  | 'expelled'
  | 'unregistered'

/** 学生列表项（api.json: StudentInfo） */
export interface StudentInfo {
  /** 学号（后端 No，字符串） */
  student_no: string
  /** 用户 ID（对应 users.id） */
  user_id: number
  name: string | null
  gender: string | null
  status: StudentStatus
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 学生详情（api.json: StudentDetail） */
export interface StudentDetail {
  user_id: number
  name: string | null
  student_no: string
  gender: string | null
  /** 入学年份 */
  enrollment_year: number
  /** 毕业年份 */
  graduation_year: number
  /** 学制（年），可为空 */
  study_duration: number | null
  /** 学生类型，可为空（后端当前未限定枚举值） */
  student_type: string | null
  status: StudentStatus
  /** 学籍状态备注，可为空 */
  status_remark: string | null
  /** 创建时间（RFC3339） */
  created_at: string
}

/** GET /api/students 分页查询参数（api.json: StudentQueryParams） */
export interface StudentQuery extends PageQuery, CreatedDateQuery {
  /** 按姓名或学号模糊搜索 */
  keyword?: string
  status?: StudentStatus
}

// ==================== 学籍档案批量接口（POST /api/students/batch/*） ====================

/** POST /api/students/batch/lookup 请求体（api.json: StudentLookup） */
export interface StudentLookupRequest {
  /** 待查询学号，按同一顺序返回已建档的学生 */
  student_nos: string[]
}

/**
 * 批量查档结果元素（文档只声明为 object）。
 * 接口说明为「只返回已建档学生，不含证件号和家庭联系方式」，
 * 因此按 StudentDetail 的字段口径声明，多余的返回字段忽略即可。
 */
export type StudentLookupItem = StudentDetail

/** 学生个人资料补丁（api.json: StudentProfilePatch，字段均可省略、可为 null） */
export interface StudentProfilePatch {
  avatar?: string | null
  /** 出生日期（YYYY-MM-DD） */
  birthday?: string | null
  email?: string | null
  ethnic?: string | null
  father_company?: string | null
  father_name?: string | null
  father_phone?: string | null
  gender?: string | null
  household_location?: string | null
  household_type?: string | null
  id_card?: string | null
  mother_company?: string | null
  mother_name?: string | null
  mother_phone?: string | null
  native_place?: string | null
  phone?: string | null
  political_status?: string | null
}

/** 学生档案记录（api.json: StudentRecord），以 type 为判别字段 */
export type StudentRecord =
  /** 学籍状态变更 */
  | { type: 'status'; status: StudentStatus; status_remark?: string | null }
  /** 个人资料字段更新 */
  | ({ type: 'profile' } & StudentProfilePatch)
  /** 入住宿舍 */
  | { type: 'check_in'; building: string; room_no: string; date: string; bed_no?: string | null }
  /** 退宿 */
  | { type: 'check_out'; date: string }
  /** 学期成绩 */
  | {
      type: 'academic'
      /** 学年起始年份（可为空） */
      academic_year?: number | null
      /** 学期标识，如 2026-2027-1；末位 0 表示学年汇总 */
      semester: string
      failed_count?: number | null
      gpa?: number | null
      gpa_rank?: number | null
    }
  /** 学年综合测评 */
  | { type: 'assessment'; academic_year: number; ranking?: number | null; score?: number | null }
  /** 困难认定 */
  | {
      type: 'hardship'
      academic_year: number
      hardship_level: string
      priority_support?: boolean | null
    }
  /** 资助发放（金额单位为分） */
  | {
      type: 'aid'
      academic_year: number
      source_key: string
      project: string
      amount_cents: number
    }
  /** 志愿服务 */
  | {
      type: 'volunteer'
      academic_year: number
      completed?: boolean | null
      minutes?: number | null
    }
  /** 获奖（金额单位为分） */
  | {
      type: 'reward'
      academic_year: number
      source_key: string
      project: string
      category: string
      amount_cents: number
      award_level?: string | null
    }
  /** 违纪记录 */
  | {
      type: 'violation'
      source_key: string
      category: string
      title: string
      severity: string
      /** 发生时间（RFC3339） */
      occurred_at: string
      description?: string | null
      /** 解除时间（RFC3339），未解除为 null */
      released_at?: string | null
    }
  /** 违纪解除 */
  | { type: 'release'; violation_id: number; released_at: string }

/** 批量操作项（api.json: StudentOperation），按 kind 判别；按数组顺序执行 */
export type StudentBatchOperation =
  /** 建档 / 更新学籍 */
  | {
      kind: 'enrollment'
      student_no: string
      enrollment_year: number
      graduation_year: number
      status: StudentStatus
      user_id?: number | null
      name?: string | null
      id_card?: string | null
      /** 学生类型，可省略（后端当前未限定枚举值） */
      student_type?: string | null
      status_remark?: string | null
      study_duration?: number | null
    }
  /** 新建组织 */
  | { kind: 'organization'; code: string; name: string; org_type: string; parent_code?: string | null }
  /** 班级任职 */
  | { kind: 'membership'; class_code: string; user_id: number; position: string; active: boolean }
  /** 新建宿舍房间 */
  | { kind: 'room'; building: string; room_no: string; capacity: number }
  /** 追加学生档案记录 */
  | { kind: 'record'; student_no: string; record: StudentRecord }

/** POST /api/students/batch/preview 与 /batch/apply 请求体（api.json: StudentBatch） */
export interface StudentBatchRequest {
  /** 按顺序执行，1 到 500 项 */
  operations: StudentBatchOperation[]
}

/** 批量执行结果（api.json: StudentBatchResult） */
export interface StudentBatchResult {
  /** 预检恒为 false；实际提交成功为 true */
  committed: boolean
  /** 按操作顺序返回关联用户 ID，组织及房间操作为 null */
  user_ids: (number | null)[]
}
