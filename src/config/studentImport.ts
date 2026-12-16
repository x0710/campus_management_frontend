/**
 * 学生档案批量导入（Excel）配置：模板工作表、列定义、示例与下拉选项。
 *
 * 模板结构（每张数据表固定 1 行表头、1 行填写说明、2 行示例，第 5 行起填真实数据）：
 *   学籍信息、班级任职、宿舍、学籍状态变更、个人资料更新、学业成绩、
 *   综合测评、困难认定、资助发放、志愿服务、获奖记录、违纪记录、违纪解除。
 * 另附「填写说明」参考表，以及供下拉选项引用的隐藏工作表（组织列表 / 班级职务列表）。
 *
 * 页面本体见 pages/archive/StudentImportView.tsx；解析逻辑见 utils/studentImport.ts。
 */

/** 批量导入页的子路由路径（相对各门户根路径） */
export const STUDENT_IMPORT_ROUTE = 'student-import'

/** 下载的模板文件名 */
export const STUDENT_IMPORT_TEMPLATE_FILE_NAME = '学生档案批量导入模板.xlsx'

/** 只接受 .xlsx 文件 */
export const STUDENT_IMPORT_EXTENSION = '.xlsx'

/** 数据起始行（1 基）：第 1 行表头、第 2 行说明、第 3–4 行示例 */
export const STUDENT_IMPORT_DATA_START_ROW = 5

/** 模板下拉选项（数据验证）作用到的最后一行（1 基），给用户预留足够多的填写行 */
export const STUDENT_IMPORT_VALIDATION_LAST_ROW = 1000

/** 模板内「填写说明」工作表名 */
export const STUDENT_IMPORT_GUIDE_SHEET_NAME = '填写说明'

/** 模板内隐藏的组织名称来源工作表名（供组织名称下拉选项引用） */
export const STUDENT_IMPORT_ORG_LOOKUP_SHEET_NAME = '组织列表'

/** 模板内隐藏的班级职务来源工作表名（供班级职务下拉选项引用） */
export const STUDENT_IMPORT_POSITION_LOOKUP_SHEET_NAME = '班级职务列表'

/** 困难认定可选等级（后端为自由文本，这里用常见三档做下拉选项） */
export const STUDENT_IMPORT_HARDSHIP_LEVELS = ['特别困难', '困难', '一般困难'] as const

/** 政治面貌可选值（个人资料更新表下拉选项） */
export const STUDENT_IMPORT_POLITICAL_STATUSES = [
  '群众',
  '共青团员',
  '中共党员',
  '中共预备党员',
] as const

/** 数据工作表标识 */
export type StudentImportSheetKey =
  | 'enrollment'
  | 'organization'
  | 'dorm'
  | 'status'
  | 'profile'
  | 'academic'
  | 'assessment'
  | 'hardship'
  | 'aid'
  | 'volunteer'
  | 'reward'
  | 'violation'
  | 'release'

/** 数据工作表顺序（也是页面填写说明的展示顺序） */
export const STUDENT_IMPORT_SHEET_ORDER: StudentImportSheetKey[] = [
  'enrollment',
  'organization',
  'dorm',
  'status',
  'profile',
  'academic',
  'assessment',
  'hardship',
  'aid',
  'volunteer',
  'reward',
  'violation',
  'release',
]

/** 数据工作表名（与模板工作表名一一对应） */
export const STUDENT_IMPORT_SHEET_NAMES: Record<StudentImportSheetKey, string> = {
  enrollment: '学籍信息',
  organization: '班级任职',
  dorm: '宿舍',
  status: '学籍状态变更',
  profile: '个人资料更新',
  academic: '学业成绩',
  assessment: '综合测评',
  hardship: '困难认定',
  aid: '资助发放',
  volunteer: '志愿服务',
  reward: '获奖记录',
  violation: '违纪记录',
  release: '违纪解除',
}

/** 模板列定义 */
export interface StudentImportColumnDef {
  /** 列标识（解析时按列标识取单元格） */
  key: string
  /** 列名 i18n key */
  labelKey: string
  /** 填写说明 i18n key（同时写入模板第 2 行） */
  descKey: string
  /** 是否必填（模板表头标红） */
  required: boolean
  /** 示例行 1（写入模板第 3 行） */
  sampleA: string
  /** 示例行 2（写入模板第 4 行） */
  sampleB: string
  /** 列宽（Excel 字符数） */
  width: number
}

/** 数据工作表定义 */
export interface StudentImportSheetDef {
  key: StudentImportSheetKey
  sheetName: string
  /** 工作表用途 i18n key */
  labelKey: string
  /** 工作表说明 i18n key */
  descKey: string
  columns: StudentImportColumnDef[]
}

/**
 * 构造一个列定义（缩短配置书写，保持字段完整）。
 * @param key 列标识（必填）
 * @param labelKey 列名 i18n key（必填）
 * @param descKey 填写说明 i18n key（必填）
 * @param required 是否必填（必填）
 * @param sampleA 示例行 1（必填）
 * @param sampleB 示例行 2（必填）
 * @param width 列宽（必填）
 * @returns StudentImportColumnDef
 */
function col(
  key: string,
  labelKey: string,
  descKey: string,
  required: boolean,
  sampleA: string,
  sampleB: string,
  width: number,
): StudentImportColumnDef {
  return { key, labelKey, descKey, required, sampleA, sampleB, width }
}

/** 学生档案批量导入模板的全部数据工作表定义 */
export const STUDENT_IMPORT_SHEET_DEFS: StudentImportSheetDef[] = [
  {
    key: 'enrollment',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.enrollment,
    labelKey: 'studentImport.sheet.enrollment',
    descKey: 'studentImport.sheetDesc.enrollment',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('idCard', 'studentImport.field.idCard', 'studentImport.desc.idCard', false, '', '', 22),
      col('enrollmentYear', 'studentRecords.enrollmentYear', 'studentImport.desc.enrollmentYear', true, '2023', '2023', 12),
      col('graduationYear', 'studentRecords.graduationYear', 'studentImport.desc.graduationYear', true, '2027', '2027', 12),
      col('studyDuration', 'studentImport.field.studyDuration', 'studentImport.desc.studyDuration', false, '4', '4', 10),
      col('studentType', 'studentImport.field.studentType', 'studentImport.desc.studentType', false, '本科', '本科', 12),
      col('status', 'studentRecords.status', 'studentImport.desc.status', true, 'enrolled', 'enrolled', 14),
      col('statusRemark', 'studentRecords.batchRecordStatusRemark', 'studentImport.desc.statusRemark', false, '', '', 24),
    ],
  },
  {
    key: 'organization',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.organization,
    labelKey: 'studentImport.sheet.organization',
    descKey: 'studentImport.sheetDesc.organization',
    columns: [
      col('orgName', 'studentImport.field.orgName', 'studentImport.desc.orgName', true, '计算机2301班', '计算机2302班', 28),
      col('userId', 'studentImport.field.userId', 'studentImport.desc.userId', true, '1001', '1002', 12),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('position', 'studentImport.field.position', 'studentImport.desc.position', true, '班长', '团支书', 18),
      col('active', 'studentImport.field.active', 'studentImport.desc.active', true, '是', '是', 12),
    ],
  },
  {
    key: 'dorm',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.dorm,
    labelKey: 'studentImport.sheet.dorm',
    descKey: 'studentImport.sheetDesc.dorm',
    columns: [
      col('dormKind', 'studentImport.field.dormKind', 'studentImport.desc.dormKind', true, 'check_in', 'check_out', 14),
      col('building', 'studentRecords.building', 'studentImport.desc.building', false, '1号楼', '1号楼', 12),
      col('roomNo', 'studentRecords.roomNo', 'studentImport.desc.roomNo', false, '101', '101', 12),
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', false, '2023001', '2023001', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '李同学', 12),
      col('bedNo', 'studentRecords.bedNo', 'studentImport.desc.bedNo', false, '1', '', 10),
      col('date', 'studentImport.field.date', 'studentImport.desc.date', false, '2023-09-01', '2024-06-30', 14),
    ],
  },
  {
    key: 'status',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.status,
    labelKey: 'studentImport.sheet.status',
    descKey: 'studentImport.sheetDesc.status',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('status', 'studentRecords.status', 'studentImport.desc.status', true, 'suspended', 'enrolled', 14),
      col('statusRemark', 'studentRecords.batchRecordStatusRemark', 'studentImport.desc.statusRemark', false, '因病休学', '复学', 24),
    ],
  },
  {
    key: 'profile',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.profile,
    labelKey: 'studentImport.sheet.profile',
    descKey: 'studentImport.sheetDesc.profile',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('gender', 'studentRecords.gender', 'studentImport.desc.gender', false, '男', '女', 8),
      col('birthday', 'profile.birthday', 'studentImport.desc.birthday', false, '2005-06-01', '2005-08-15', 14),
      col('phone', 'profile.phone', 'studentImport.desc.phone', false, '13800000000', '13900000000', 16),
      col('email', 'profile.email', 'studentImport.desc.email', false, 'a@example.com', 'b@example.com', 22),
      col('ethnic', 'studentImport.field.ethnic', 'studentImport.desc.ethnic', false, '汉族', '汉族', 10),
      col('politicalStatus', 'studentImport.field.politicalStatus', 'studentImport.desc.politicalStatus', false, '群众', '共青团员', 14),
      col('nativePlace', 'studentImport.field.nativePlace', 'studentImport.desc.nativePlace', false, '江西吉安', '江西南昌', 16),
      col('householdLocation', 'studentImport.field.householdLocation', 'studentImport.desc.householdLocation', false, '', '', 26),
      col('householdType', 'studentImport.field.householdType', 'studentImport.desc.householdType', false, '城镇', '农村', 12),
      col('fatherName', 'studentImport.field.fatherName', 'studentImport.desc.fatherName', false, '', '', 12),
      col('fatherPhone', 'studentImport.field.fatherPhone', 'studentImport.desc.fatherPhone', false, '', '', 16),
      col('fatherCompany', 'studentImport.field.fatherCompany', 'studentImport.desc.fatherCompany', false, '', '', 22),
      col('motherName', 'studentImport.field.motherName', 'studentImport.desc.motherName', false, '', '', 12),
      col('motherPhone', 'studentImport.field.motherPhone', 'studentImport.desc.motherPhone', false, '', '', 16),
      col('motherCompany', 'studentImport.field.motherCompany', 'studentImport.desc.motherCompany', false, '', '', 22),
      col('idCard', 'studentImport.field.idCard', 'studentImport.desc.idCard', false, '', '', 22),
    ],
  },
  {
    key: 'academic',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.academic,
    labelKey: 'studentImport.sheet.academic',
    descKey: 'studentImport.sheetDesc.academic',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('academicYear', 'studentRecords.academicYear', 'studentImport.desc.academicYear', true, '2023', '2023', 12),
      col('semester', 'studentRecords.semester', 'studentImport.desc.semester', true, '2023-2024-1', '2023-2024-2', 18),
      col('gpa', 'studentRecords.gpa', 'studentImport.desc.gpa', false, '3.6', '3.8', 10),
      col('gpaRank', 'studentRecords.gpaRank', 'studentImport.desc.gpaRank', false, '12', '8', 12),
      col('failedCount', 'studentRecords.failedCount', 'studentImport.desc.failedCount', false, '0', '0', 12),
    ],
  },
  {
    key: 'assessment',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.assessment,
    labelKey: 'studentImport.sheet.assessment',
    descKey: 'studentImport.sheetDesc.assessment',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('academicYear', 'studentRecords.academicYear', 'studentImport.desc.academicYear', true, '2023', '2023', 12),
      col('score', 'studentRecords.score', 'studentImport.desc.score', false, '86.5', '90', 10),
      col('ranking', 'studentRecords.ranking', 'studentImport.desc.ranking', false, '15', '6', 10),
    ],
  },
  {
    key: 'hardship',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.hardship,
    labelKey: 'studentImport.sheet.hardship',
    descKey: 'studentImport.sheetDesc.hardship',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('academicYear', 'studentRecords.academicYear', 'studentImport.desc.academicYear', true, '2023', '2023', 12),
      col('hardshipLevel', 'studentRecords.hardshipLevel', 'studentImport.desc.hardshipLevel', true, '一般困难', '特别困难', 14),
      col('prioritySupport', 'studentRecords.prioritySupport', 'studentImport.desc.prioritySupport', false, '否', '是', 12),
    ],
  },
  {
    key: 'aid',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.aid,
    labelKey: 'studentImport.sheet.aid',
    descKey: 'studentImport.sheetDesc.aid',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('academicYear', 'studentRecords.academicYear', 'studentImport.desc.academicYear', true, '2023', '2023', 12),
      col('project', 'studentRecords.project', 'studentImport.desc.project', true, '国家助学金', '国家助学金', 20),
      col('amountYuan', 'studentImport.field.amountYuan', 'studentImport.desc.amountYuan', true, '3300', '3300', 14),
    ],
  },
  {
    key: 'volunteer',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.volunteer,
    labelKey: 'studentImport.sheet.volunteer',
    descKey: 'studentImport.sheetDesc.volunteer',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('academicYear', 'studentRecords.academicYear', 'studentImport.desc.academicYear', true, '2023', '2023', 12),
      col('minutes', 'studentRecords.minutes', 'studentImport.desc.minutes', false, '120', '60', 16),
      col('completed', 'studentRecords.completed', 'studentImport.desc.completed', false, '是', '否', 12),
    ],
  },
  {
    key: 'reward',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.reward,
    labelKey: 'studentImport.sheet.reward',
    descKey: 'studentImport.sheetDesc.reward',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('academicYear', 'studentRecords.academicYear', 'studentImport.desc.academicYear', true, '2023', '2023', 12),
      col('project', 'studentRecords.project', 'studentImport.desc.project', true, '国家励志奖学金', '校级一等奖学金', 22),
      col('category', 'studentRecords.category', 'studentImport.desc.category', true, '奖学金', '奖学金', 14),
      col('amountYuan', 'studentImport.field.amountYuan', 'studentImport.desc.amountYuan', true, '5000', '2000', 14),
      col('awardLevel', 'studentRecords.awardLevel', 'studentImport.desc.awardLevel', false, '国家级', '校级', 12),
    ],
  },
  {
    key: 'violation',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.violation,
    labelKey: 'studentImport.sheet.violation',
    descKey: 'studentImport.sheetDesc.violation',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('category', 'studentRecords.category', 'studentImport.desc.category', true, '迟到', '旷课', 14),
      col('title', 'studentRecords.recordTitle', 'studentImport.desc.title', true, '迟到通报', '旷课警告', 22),
      col('severity', 'studentRecords.severity', 'studentImport.desc.severity', true, 'low', 'medium', 14),
      col('occurredAt', 'studentRecords.occurredAt', 'studentImport.desc.occurredAt', true, '2023-10-12 08:00', '2023-11-01 10:00', 20),
      col('releasedAt', 'studentRecords.releasedAt', 'studentImport.desc.releasedAt', false, '', '', 20),
      col('description', 'studentRecords.description', 'studentImport.desc.description', false, '', '', 30),
    ],
  },
  {
    key: 'release',
    sheetName: STUDENT_IMPORT_SHEET_NAMES.release,
    labelKey: 'studentImport.sheet.release',
    descKey: 'studentImport.sheetDesc.release',
    columns: [
      col('studentNo', 'studentRecords.batchRecordStudentNo', 'studentImport.desc.studentNo', true, '2023001', '2023002', 18),
      col('name', 'studentRecords.name', 'studentImport.desc.name', false, '李同学', '王同学', 12),
      col('violationId', 'studentImport.field.violationId', 'studentImport.desc.violationId', true, '1', '2', 14),
      col('releasedAt', 'studentRecords.releasedAt', 'studentImport.desc.releasedAt', true, '2024-01-01 00:00', '2024-02-01 00:00', 20),
    ],
  },
]

/** 按工作表标识取定义 */
export const STUDENT_IMPORT_SHEET_DEF_BY_KEY: Record<StudentImportSheetKey, StudentImportSheetDef> =
  Object.fromEntries(STUDENT_IMPORT_SHEET_DEFS.map((def) => [def.key, def])) as Record<
    StudentImportSheetKey,
    StudentImportSheetDef
  >

/** 宿舍操作类型（value 为后端语义，labels 用于填写与展示） */
export const STUDENT_IMPORT_DORM_KINDS = [
  { value: 'check_in', labelKey: 'studentImport.kind.check_in' },
  { value: 'check_out', labelKey: 'studentImport.kind.check_out' },
] as const
