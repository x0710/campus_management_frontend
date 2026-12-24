/**
 * 学生档案记录类型定义：学业统计、综合测评、住宿历史、困难认定、资助明细、
 * 公益服务、奖励及奖学金、处分记录。
 *
 * 对应后端 student 模块（均为按 uid 分页查询，统一返回 PaginatedResponse）：
 *   GET /api/students/{uid}/academic       学业统计（额外支持 semester）
 *   GET /api/students/{uid}/assessments    综合测评
 *   GET /api/students/{uid}/accommodations 住宿历史
 *   GET /api/students/{uid}/hardships      困难认定
 *   GET /api/students/{uid}/financial-aids 资助明细
 *   GET /api/students/{uid}/volunteers     公益服务
 *   GET /api/students/{uid}/rewards        奖励及奖学金
 *   GET /api/students/{uid}/violations     处分记录
 *
 * 日期统一使用 RFC3339 字符串；金额字段单位为「分」（amount_cents）。
 */
import type { PageQuery } from './common'

/** 档案记录公共查询参数（除学业统计外的 7 个接口） */
export interface StudentRecordQuery extends PageQuery {
  /** 学年起始年份，如 2025 */
  academic_year?: number
}

/** 学业统计查询参数：学年为必填项（文档标记 required），并额外支持按学期筛选 */
export interface StudentAcademicQuery extends StudentRecordQuery {
  /** 学年起始年份，如 2026 表示 2026—2027 学年（必填） */
  academic_year: number
  /** 学期标识，如 2026-2027-1；末位 0 表示学年汇总 */
  semester?: string
}

/** 学业统计（GET /api/students/{uid}/academic 返回项，api.json: AcademicSummary） */
export interface StudentAcademicSummary {
  id: number
  /** 学年起始年份 */
  academic_year: number
  /** 学期标识 */
  semester: string
  /** 平均绩点 */
  gpa: number | null
  /** 绩点排名 */
  gpa_rank: number | null
  /** 不及格门数 */
  failed_count: number | null
}

/** 综合测评（GET /api/students/{uid}/assessments 返回项） */
export interface StudentAssessment {
  id: number
  academic_year: number
  /** 测评得分 */
  score: number | null
  /** 测评排名 */
  ranking: number | null
}

/**
 * 住宿历史（GET /api/students/{uid}/accommodations 返回项）。
 * 按住宿日期与学年是否重叠筛选，学年自 9 月 1 日起算。
 */
export interface StudentAccommodation {
  id: number
  /** 楼栋 */
  building: string
  /** 房间号 */
  room_no: string
  /** 床位号 */
  bed_no: string | null
  /** 入住日期 */
  check_in_date: string
  /** 退宿日期；未退宿为 null */
  check_out_date: string | null
}

/** 困难认定（GET /api/students/{uid}/hardships 返回项） */
export interface StudentHardship {
  id: number
  academic_year: number
  /** 困难等级 */
  hardship_level: string
  /** 是否重点保障 */
  priority_support: boolean | null
}

/** 资助明细（GET /api/students/{uid}/financial-aids 返回项） */
export interface StudentFinancialAid {
  id: number
  academic_year: number
  /** 资助项目名称 */
  project: string
  /** 金额，单位分 */
  amount_cents: number
  /** 业务名称（日期 + 项目名称） */
  source_key: string
}

/** 全校资助记录行（GET /api/financial-aids 返回项，附带学生信息） */
export interface FinancialAidRow extends StudentFinancialAid {
  user_id: number
  student_no: string
  name: string | null
}

/** GET /api/financial-aids 查询参数 */
export interface FinancialAidListQuery extends PageQuery {
  /** 学年起始年份，如 2026 表示 2026—2027 学年 */
  academic_year?: number
  /** 按姓名或学号模糊搜索 */
  keyword?: string
  /** 按资助项目名称模糊搜索 */
  project?: string
  /** 组织 ID，包含所有下级组织 */
  organization_id?: number
}

/** 全校困难认定行（GET /api/hardships 返回项，附带学生信息） */
export interface HardshipRow extends StudentHardship {
  user_id: number
  student_no: string
  name: string | null
}

/** GET /api/hardships 查询参数 */
export interface HardshipListQuery extends PageQuery {
  /** 学年起始年份，如 2026 表示 2026—2027 学年 */
  academic_year?: number
  /** 按姓名或学号模糊搜索 */
  keyword?: string
  /** 精确匹配困难等级 */
  hardship_level?: string
  /** 是否重点保障 */
  priority_support?: boolean
  /** 组织 ID，包含所有下级组织 */
  organization_id?: number
}

/** 公益服务（GET /api/students/{uid}/volunteers 返回项） */
export interface StudentVolunteer {
  id: number
  academic_year: number
  /** 服务时长（分钟） */
  minutes: number | null
  /** 是否已完成 */
  completed: boolean | null
}

/** 奖励记录来源：奖励表或资助表中项目名含「奖学金」的记录 */
export type StudentRewardSource = 'rewarding' | 'financial_aid'

/**
 * 奖励及奖学金（GET /api/students/{uid}/rewards 返回项）。
 * 仅在另有该学生资助读取权限时，才会合并资助项目中名称含「奖学金」的记录。
 */
export interface StudentReward {
  id: number
  /** 来源表；需与 id 组合识别唯一记录（两表 id 可能重复） */
  source: StudentRewardSource
  /** 奖励 / 资助项目名称 */
  project: string
  /** 金额，单位分 */
  amount_cents: number
  /** 学年起始年份；资助来源可能为 null */
  academic_year: number | null
  /** 奖励类别 */
  category: string | null
  /** 获奖等级 */
  award_level: string | null
  /** 业务名称（日期 + 项目名称；资助来源时有值） */
  source_key: string | null
}

/**
 * 处分记录（GET /api/students/{uid}/violations 返回项）。
 * 按北京时间处分发生日期筛选，学年自 9 月 1 日起算。
 */
export interface StudentViolation {
  id: number
  /** 处分类别 */
  category: string
  /** 处分标题 */
  title: string
  /** 严重程度（文档此处声明为普通字符串，取值同 ViolationSeverity 枚举） */
  severity: string
  /** 处分发生时间（RFC3339） */
  occurred_at: string
  /** 记录人用户 ID */
  recorder_id: number
  /** 处分说明 */
  description: string | null
  /** 发生地点 */
  location: string | null
  /** 附件文件 ID */
  attachment: number | null
  /** 解除时间（RFC3339）；未解除为 null */
  released_at: string | null
  /** 业务名称（日期 + 事项名称） */
  source_key: string | null
}
