/**
 * 学生档案单条新增弹窗（可复用）。
 *
 * 按操作类型渲染表单，校验后通过 POST /api/students/batch/apply 提交一条操作；
 * 适用于各独立管理页面的「新增」按钮。提交成功后刷新页面数据。
 */
import {
  App as AntdApp,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { listAllOrganizations } from '../../api/organizations'
import { listAllPositions } from '../../api/positions'
import { applyStudentBatch } from '../../api/students'
import type {
  StudentBatchOperation,
  StudentInfo,
  StudentProfilePatch,
  StudentRecord,
  StudentStatus,
} from '../../api/types/students'
import type { OrganizationInfo } from '../../api/types/organizations'
import type { PositionDetail } from '../../api/types/positions'
import { isPositionUsableInOrganization } from '../../utils/bulkMemberCheck'
import { buildOrgOptions, buildPositionOptions } from '../../utils/bulkMemberOptions'
import {
  STUDENT_IMPORT_HARDSHIP_LEVELS,
  STUDENT_IMPORT_POLITICAL_STATUSES,
} from '../../config/studentImport'
import {
  STUDENT_STATUS_ORDER,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { VIOLATION_SEVERITY_ORDER } from '../../config/violation'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useT } from '../../i18n'
import { yuanToCents } from '../../utils/money'
import { getCurrentAcademicYear } from '../../utils/studentRecords'
import { formatBusinessDate } from '../../utils/studentImport'
import StudentSelect from './StudentSelect'

/** 独立管理页面支持的档案操作类型 */
export type StudentArchiveOperationType =
  | 'enrollment'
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
  | 'check_in'
  | 'check_out'
  | 'membership'
  | 'room'
  | 'organization'

/** 弹窗表单值（按操作类型使用其中一部分字段） */
interface OperationFormValues {
  student_no?: string
  name?: string
  id_card?: string
  enrollment_year?: number | null
  graduation_year?: number | null
  study_duration?: number | null
  student_type?: string
  status?: StudentStatus
  status_remark?: string
  gender?: string
  birthday?: Dayjs
  phone?: string
  email?: string
  ethnic?: string
  political_status?: string
  native_place?: string
  household_location?: string
  household_type?: string
  father_name?: string
  father_phone?: string
  father_company?: string
  mother_name?: string
  mother_phone?: string
  mother_company?: string
  academic_year?: number | null
  semester?: string
  gpa?: number | null
  gpa_rank?: number | null
  failed_count?: number | null
  score?: number | null
  ranking?: number | null
  hardship_level?: string
  priority_support?: boolean
  project?: string
  amount_yuan?: number | null
  minutes?: number | null
  completed?: boolean
  category?: string
  award_level?: string
  title?: string
  severity?: string
  occurred_at?: Dayjs
  released_at?: Dayjs
  description?: string
  violation_id?: number | null
  building?: string
  room_no?: string
  bed_no?: string
  date?: Dayjs
  org_id?: number
  position_code?: string
  active?: boolean
  capacity?: number | null
  code?: string
  org_type?: string
  parent_code?: string
}

/**
 * 把表单值转换为一条批量操作。
 * @param type 操作类型（必填）
 * @param values 表单值（必填）
 * @param student 当前选中的学生（必填，组织/房间类型可为空）
 * @param organizations 组织列表（成员任职时需要，必填）
 * @returns StudentBatchOperation | null 必填项缺失时返回 null
 */
function buildOperation(
  type: StudentArchiveOperationType,
  values: OperationFormValues,
  student: StudentInfo | null,
  organizations: OrganizationInfo[],
): StudentBatchOperation | null {
  const trimmed = (value: string | undefined): string | null =>
    value?.trim() ? value.trim() : null

  if (type === 'enrollment') {
    if (
      !values.student_no?.trim() ||
      values.enrollment_year == null ||
      values.graduation_year == null ||
      !values.status
    ) {
      return null
    }
    return {
      kind: 'enrollment',
      student_no: values.student_no.trim(),
      enrollment_year: values.enrollment_year,
      graduation_year: values.graduation_year,
      status: values.status,
      name: trimmed(values.name),
      id_card: trimmed(values.id_card),
      student_type: trimmed(values.student_type),
      status_remark: trimmed(values.status_remark),
      study_duration: values.study_duration ?? null,
    }
  }

  if (type === 'membership') {
    if (!student || values.org_id == null || !values.position_code || values.active == null) {
      return null
    }
    const organization = organizations.find((org) => org.id === values.org_id)
    if (!organization) return null
    return {
      kind: 'membership',
      class_code: organization.code,
      user_id: student.user_id,
      position: values.position_code,
      active: values.active,
    }
  }

  if (type === 'room') {
    if (!values.building?.trim() || !values.room_no?.trim() || values.capacity == null) {
      return null
    }
    return {
      kind: 'room',
      building: values.building.trim(),
      room_no: values.room_no.trim(),
      capacity: values.capacity,
    }
  }

  if (type === 'organization') {
    if (!values.code?.trim() || !values.name?.trim() || !values.org_type?.trim()) return null
    return {
      kind: 'organization',
      code: values.code.trim(),
      name: values.name.trim(),
      org_type: values.org_type.trim(),
      parent_code: trimmed(values.parent_code),
    }
  }

  if (!student) return null
  const academicYear = values.academic_year ?? null
  let record: StudentRecord | null = null

  switch (type) {
    case 'status':
      if (!values.status) return null
      record = {
        type: 'status',
        status: values.status,
        status_remark: trimmed(values.status_remark),
      }
      break
    case 'profile': {
      const patch: StudentProfilePatch = {
        ...(trimmed(values.gender) ? { gender: trimmed(values.gender) } : {}),
        ...(values.birthday ? { birthday: values.birthday.format('YYYY-MM-DD') } : {}),
        ...(trimmed(values.phone) ? { phone: trimmed(values.phone) } : {}),
        ...(trimmed(values.email) ? { email: trimmed(values.email) } : {}),
        ...(trimmed(values.ethnic) ? { ethnic: trimmed(values.ethnic) } : {}),
        ...(trimmed(values.political_status)
          ? { political_status: trimmed(values.political_status) }
          : {}),
        ...(trimmed(values.native_place) ? { native_place: trimmed(values.native_place) } : {}),
        ...(trimmed(values.household_location)
          ? { household_location: trimmed(values.household_location) }
          : {}),
        ...(trimmed(values.household_type)
          ? { household_type: trimmed(values.household_type) }
          : {}),
        ...(trimmed(values.father_name) ? { father_name: trimmed(values.father_name) } : {}),
        ...(trimmed(values.father_phone) ? { father_phone: trimmed(values.father_phone) } : {}),
        ...(trimmed(values.father_company)
          ? { father_company: trimmed(values.father_company) }
          : {}),
        ...(trimmed(values.mother_name) ? { mother_name: trimmed(values.mother_name) } : {}),
        ...(trimmed(values.mother_phone) ? { mother_phone: trimmed(values.mother_phone) } : {}),
        ...(trimmed(values.mother_company)
          ? { mother_company: trimmed(values.mother_company) }
          : {}),
        ...(trimmed(values.id_card) ? { id_card: trimmed(values.id_card) } : {}),
      }
      if (Object.keys(patch).length === 0) return null
      record = { type: 'profile', ...patch }
      break
    }
    case 'academic':
      if (academicYear == null || !values.semester?.trim()) return null
      record = {
        type: 'academic',
        academic_year: academicYear,
        semester: values.semester.trim(),
        gpa: values.gpa ?? null,
        gpa_rank: values.gpa_rank ?? null,
        failed_count: values.failed_count ?? null,
      }
      break
    case 'assessment':
      if (academicYear == null) return null
      record = {
        type: 'assessment',
        academic_year: academicYear,
        score: values.score ?? null,
        ranking: values.ranking ?? null,
      }
      break
    case 'hardship':
      if (academicYear == null || !values.hardship_level) return null
      record = {
        type: 'hardship',
        academic_year: academicYear,
        hardship_level: values.hardship_level,
        priority_support: values.priority_support ?? null,
      }
      break
    case 'aid':
      if (academicYear == null || !values.project?.trim() || values.amount_yuan == null) return null
      record = {
        type: 'aid',
        academic_year: academicYear,
        source_key: `${formatBusinessDate(new Date())}${values.project.trim()}`,
        project: values.project.trim(),
        amount_cents: yuanToCents(values.amount_yuan),
      }
      break
    case 'volunteer':
      if (academicYear == null) return null
      record = {
        type: 'volunteer',
        academic_year: academicYear,
        minutes: values.minutes ?? null,
        completed: values.completed ?? null,
      }
      break
    case 'reward':
      if (
        academicYear == null ||
        !values.project?.trim() ||
        !values.category?.trim() ||
        values.amount_yuan == null
      ) {
        return null
      }
      record = {
        type: 'reward',
        academic_year: academicYear,
        source_key: `${formatBusinessDate(new Date())}${values.project.trim()}`,
        project: values.project.trim(),
        category: values.category.trim(),
        amount_cents: yuanToCents(values.amount_yuan),
        award_level: trimmed(values.award_level),
      }
      break
    case 'violation':
      if (
        !values.category?.trim() ||
        !values.title?.trim() ||
        !values.severity ||
        !values.occurred_at
      ) {
        return null
      }
      record = {
        type: 'violation',
        source_key: `${formatBusinessDate(values.occurred_at.toDate())}${values.title.trim()}`,
        category: values.category.trim(),
        title: values.title.trim(),
        severity: values.severity,
        occurred_at: values.occurred_at.toISOString(),
        description: trimmed(values.description),
        released_at: values.released_at ? values.released_at.toISOString() : null,
      }
      break
    case 'release':
      if (values.violation_id == null || !values.released_at) return null
      record = {
        type: 'release',
        violation_id: values.violation_id,
        released_at: values.released_at.toISOString(),
      }
      break
    case 'check_in':
      if (!values.building?.trim() || !values.room_no?.trim() || !values.date) return null
      record = {
        type: 'check_in',
        building: values.building.trim(),
        room_no: values.room_no.trim(),
        date: values.date.format('YYYY-MM-DD'),
        bed_no: trimmed(values.bed_no),
      }
      break
    case 'check_out':
      if (!values.date) return null
      record = { type: 'check_out', date: values.date.format('YYYY-MM-DD') }
      break
    default:
      return null
  }

  return { kind: 'record', student_no: student.student_no, record }
}

/**
 * 学生档案单条新增弹窗。
 * 需要学生的操作在弹窗内先选择学生再填写信息，无需页面顶部预先选人。
 * @param props 类型：{ type: StudentArchiveOperationType; student: StudentInfo | null; requireStudent?: boolean; onClose: () => void; onApplied: (picked?: StudentInfo | null) => void }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function StudentArchiveOperationModal({
  type,
  student,
  requireStudent = false,
  onClose,
  onApplied,
}: {
  type: StudentArchiveOperationType
  /** 页面已选学生（可为空，为空时在弹窗内选择） */
  student: StudentInfo | null
  /** 本次操作是否需要学生（决定弹窗内是否展示选择学生入口） */
  requireStudent?: boolean
  onClose: () => void
  /** 提交成功回调，回传本次实际使用的学生，便于页面同步选中态 */
  onApplied: (picked?: StudentInfo | null) => void
}) {
  const t = useT()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const [form] = Form.useForm<OperationFormValues>()
  const [saving, setSaving] = useState(false)
  const [organizations, setOrganizations] = useState<OrganizationInfo[]>([])
  const [positions, setPositions] = useState<PositionDetail[]>([])
  // 弹窗内选中的学生：初始沿用页面已选学生
  const [picked, setPicked] = useState<StudentInfo | null>(student)

  useEffect(() => {
    if (type !== 'membership') return
    let cancelled = false
    Promise.all([listAllOrganizations(), listAllPositions()])
      .then(([orgs, pos]) => {
        if (cancelled) return
        setOrganizations(orgs)
        setPositions(pos)
      })
      .catch((err: unknown) => {
        if (!cancelled) reportError(err)
      })
    return () => {
      cancelled = true
    }
  }, [type, reportError])

  const selectedOrgId = Form.useWatch('org_id', form)
  const orgOptions = useMemo(
    () => buildOrgOptions(organizations).map((option) => ({ value: option.id, label: option.label })),
    [organizations],
  )
  const positionOptions = useMemo(() => {
    const usable = selectedOrgId
      ? positions.filter((position) =>
          isPositionUsableInOrganization(position, selectedOrgId, organizations),
        )
      : positions
    return buildPositionOptions(usable).map((option) => ({
      value: option.code,
      label: option.label,
    }))
  }, [positions, organizations, selectedOrgId])

  const requiredRule = { required: true, message: t('studentArchiveManage.requiredField') }
  const boolOptions = [
    { value: true, label: t('studentRecords.boolYes') },
    { value: false, label: t('studentRecords.boolNo') },
  ]
  const statusOptions = STUDENT_STATUS_ORDER.map((status) => ({
    value: status,
    label: getStudentStatusLabel(status, t),
  }))
  const currentYear = getCurrentAcademicYear()
  const titleMap: Record<StudentArchiveOperationType, string> = {
    enrollment: 'studentArchiveManage.addEnrollment',
    status: 'studentArchiveManage.addStatus',
    profile: 'studentArchiveManage.addProfile',
    academic: 'studentArchiveManage.addAcademic',
    assessment: 'studentArchiveManage.addAssessment',
    hardship: 'studentArchiveManage.addHardship',
    aid: 'studentArchiveManage.addAid',
    volunteer: 'studentArchiveManage.addVolunteer',
    reward: 'studentArchiveManage.addReward',
    violation: 'studentArchiveManage.addViolation',
    release: 'studentArchiveManage.addRelease',
    check_in: 'studentArchiveManage.addCheckIn',
    check_out: 'studentArchiveManage.addCheckOut',
    membership: 'studentArchiveManage.addMembership',
    room: 'studentArchiveManage.addRoom',
    organization: 'studentArchiveManage.addOrganization',
  }

  const initialValues = useMemo<OperationFormValues>(() => {
    const base: OperationFormValues = {}
    if (picked) {
      base.student_no = picked.student_no
      base.name = picked.name ?? undefined
    }
    if (
      type === 'academic' ||
      type === 'assessment' ||
      type === 'hardship' ||
      type === 'aid' ||
      type === 'volunteer' ||
      type === 'reward'
    ) {
      base.academic_year = currentYear
    }
    if (type === 'membership') base.active = true
    if (type === 'violation') base.occurred_at = dayjs()
    if (type === 'check_in' || type === 'check_out') base.date = dayjs()
    if (type === 'release') base.released_at = dayjs()
    return base
  }, [picked, type, currentYear])

  const submit = async () => {
    if (requireStudent && !picked) {
      message.warning(t('studentArchiveManage.studentRequired'))
      return
    }
    let values: OperationFormValues
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    const operation = buildOperation(type, values, picked, organizations)
    if (!operation) {
      message.warning(
        t(
          type === 'profile'
            ? 'studentArchiveManage.profileEmpty'
            : 'studentArchiveManage.requiredField',
        ),
      )
      return
    }
    setSaving(true)
    try {
      await applyStudentBatch({ operations: [operation] })
      message.success(t('studentArchiveManage.saveSuccess'))
      onApplied(picked)
      onClose()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  const yearField = (
    <Form.Item
      name="academic_year"
      label={t('studentRecords.academicYear')}
      rules={[requiredRule]}
    >
      <InputNumber min={1900} max={2200} precision={0} style={{ width: '100%' }} />
    </Form.Item>
  )

  const renderFields = () => {
    switch (type) {
      case 'enrollment':
        return (
          <>
            <Form.Item name="student_no" label={t('studentRecords.studentNo')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="name" label={t('studentRecords.name')}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="id_card" label={t('studentImport.field.idCard')}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item
              name="enrollment_year"
              label={t('studentRecords.enrollmentYear')}
              rules={[requiredRule]}
            >
              <InputNumber min={1900} max={2200} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="graduation_year"
              label={t('studentRecords.graduationYear')}
              rules={[requiredRule]}
            >
              <InputNumber min={1900} max={2200} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="study_duration" label={t('studentImport.field.studyDuration')}>
              <InputNumber min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="student_type" label={t('studentImport.field.studentType')}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="status" label={t('studentRecords.status')} rules={[requiredRule]}>
              <Select options={statusOptions} placeholder={t('studentRecords.batchRecordSelectPlaceholder')} />
            </Form.Item>
            <Form.Item
              name="status_remark"
              label={t('studentRecords.batchRecordStatusRemark')}
            >
              <Input maxLength={1000} />
            </Form.Item>
          </>
        )
      case 'status':
        return (
          <>
            <Form.Item name="status" label={t('studentRecords.status')} rules={[requiredRule]}>
              <Select options={statusOptions} placeholder={t('studentRecords.batchRecordSelectPlaceholder')} />
            </Form.Item>
            <Form.Item name="status_remark" label={t('studentRecords.batchRecordStatusRemark')}>
              <Input maxLength={1000} />
            </Form.Item>
          </>
        )
      case 'profile':
        return (
          <>
            <Form.Item name="gender" label={t('studentRecords.gender')}>
              <Select
                allowClear
                options={[
                  { value: '男', label: t('profile.male') },
                  { value: '女', label: t('profile.female') },
                ]}
              />
            </Form.Item>
            <Form.Item name="birthday" label={t('profile.birthday')}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="phone" label={t('profile.phone')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="email" label={t('profile.email')}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="ethnic" label={t('studentImport.field.ethnic')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="political_status" label={t('studentImport.field.politicalStatus')}>
              <Select allowClear options={STUDENT_IMPORT_POLITICAL_STATUSES.map((value) => ({ value, label: value }))} />
            </Form.Item>
            <Form.Item name="native_place" label={t('studentImport.field.nativePlace')}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="household_location" label={t('studentImport.field.householdLocation')}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="household_type" label={t('studentImport.field.householdType')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="father_name" label={t('studentImport.field.fatherName')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="father_phone" label={t('studentImport.field.fatherPhone')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="father_company" label={t('studentImport.field.fatherCompany')}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="mother_name" label={t('studentImport.field.motherName')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="mother_phone" label={t('studentImport.field.motherPhone')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="mother_company" label={t('studentImport.field.motherCompany')}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="id_card" label={t('studentImport.field.idCard')}>
              <Input maxLength={50} />
            </Form.Item>
          </>
        )
      case 'academic':
        return (
          <>
            {yearField}
            <Form.Item name="semester" label={t('studentRecords.semester')} rules={[requiredRule]}>
              <Input maxLength={32} placeholder="2026-2027-1" />
            </Form.Item>
            <Form.Item name="gpa" label={t('studentRecords.gpa')}>
              <InputNumber min={0} max={100} step={0.1} precision={2} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="gpa_rank" label={t('studentRecords.gpaRank')}>
              <InputNumber min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="failed_count" label={t('studentRecords.failedCount')}>
              <InputNumber min={0} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </>
        )
      case 'assessment':
        return (
          <>
            {yearField}
            <Form.Item name="score" label={t('studentRecords.score')}>
              <InputNumber min={0} precision={2} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="ranking" label={t('studentRecords.ranking')}>
              <InputNumber min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </>
        )
      case 'hardship':
        return (
          <>
            {yearField}
            <Form.Item
              name="hardship_level"
              label={t('studentRecords.hardshipLevel')}
              rules={[requiredRule]}
            >
              <Select
                options={STUDENT_IMPORT_HARDSHIP_LEVELS.map((value) => ({ value, label: value }))}
              />
            </Form.Item>
            <Form.Item name="priority_support" label={t('studentRecords.prioritySupport')}>
              <Select allowClear options={boolOptions} />
            </Form.Item>
          </>
        )
      case 'aid':
        return (
          <>
            {yearField}
            <Form.Item name="project" label={t('studentRecords.project')} rules={[requiredRule]}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item
              name="amount_yuan"
              label={t('studentImport.field.amountYuan')}
              rules={[requiredRule]}
            >
              <InputNumber min={0} precision={2} step={100} style={{ width: '100%' }} />
            </Form.Item>
          </>
        )
      case 'volunteer':
        return (
          <>
            {yearField}
            <Form.Item name="minutes" label={t('studentRecords.minutes')}>
              <InputNumber min={0} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="completed" label={t('studentRecords.completed')}>
              <Select allowClear options={boolOptions} />
            </Form.Item>
          </>
        )
      case 'reward':
        return (
          <>
            {yearField}
            <Form.Item name="project" label={t('studentRecords.project')} rules={[requiredRule]}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="category" label={t('studentRecords.category')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item
              name="amount_yuan"
              label={t('studentImport.field.amountYuan')}
              rules={[requiredRule]}
            >
              <InputNumber min={0} precision={2} step={100} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="award_level" label={t('studentRecords.awardLevel')}>
              <Input maxLength={100} />
            </Form.Item>
          </>
        )
      case 'violation':
        return (
          <>
            <Form.Item name="category" label={t('studentRecords.category')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="title" label={t('studentRecords.recordTitle')} rules={[requiredRule]}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="severity" label={t('studentRecords.severity')} rules={[requiredRule]}>
              <Select
                options={VIOLATION_SEVERITY_ORDER.map((value) => ({
                  value,
                  label: t(`memberDetail.severity_${value}`),
                }))}
              />
            </Form.Item>
            <Form.Item
              name="occurred_at"
              label={t('studentRecords.occurredAt')}
              rules={[requiredRule]}
            >
              <DatePicker showTime style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="released_at" label={t('studentRecords.releasedAt')}>
              <DatePicker showTime style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="description" label={t('studentRecords.description')}>
              <Input.TextArea rows={3} maxLength={2000} showCount />
            </Form.Item>
          </>
        )
      case 'release':
        return (
          <>
            <Form.Item
              name="violation_id"
              label={t('studentImport.field.violationId')}
              rules={[requiredRule]}
            >
              <InputNumber min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="released_at"
              label={t('studentRecords.releasedAt')}
              rules={[requiredRule]}
            >
              <DatePicker showTime style={{ width: '100%' }} />
            </Form.Item>
          </>
        )
      case 'check_in':
        return (
          <>
            <Form.Item name="building" label={t('studentRecords.building')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="room_no" label={t('studentRecords.roomNo')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="bed_no" label={t('studentRecords.bedNo')}>
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item
              name="date"
              label={t('studentImport.field.date')}
              rules={[requiredRule]}
            >
              <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} />
            </Form.Item>
          </>
        )
      case 'check_out':
        return (
          <Form.Item name="date" label={t('studentImport.field.date')} rules={[requiredRule]}>
            <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} />
          </Form.Item>
        )
      case 'membership':
        return (
          <>
            <Form.Item
              name="org_id"
              label={t('studentImport.field.orgName')}
              rules={[requiredRule]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={orgOptions}
                placeholder={t('studentArchiveManage.chooseOrg')}
              />
            </Form.Item>
            <Form.Item
              name="position_code"
              label={t('studentImport.field.position')}
              rules={[requiredRule]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={positionOptions}
                placeholder={t('studentArchiveManage.choosePosition')}
              />
            </Form.Item>
            <Form.Item name="active" label={t('studentImport.field.active')} rules={[requiredRule]}>
              <Select options={boolOptions} />
            </Form.Item>
          </>
        )
      case 'room':
        return (
          <>
            <Form.Item name="building" label={t('studentRecords.building')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="room_no" label={t('studentRecords.roomNo')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item
              name="capacity"
              label={t('studentImport.field.capacity')}
              rules={[requiredRule]}
            >
              <InputNumber min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </>
        )
      case 'organization':
        return (
          <>
            <Form.Item name="code" label={t('studentImport.field.orgCode')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="name" label={t('studentImport.field.orgName')} rules={[requiredRule]}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="org_type" label={t('studentImport.field.orgType')} rules={[requiredRule]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="parent_code" label={t('studentImport.field.parentCode')}>
              <Input maxLength={100} />
            </Form.Item>
          </>
        )
      default:
        return null
    }
  }

  return (
    <Modal
      open
      title={t(titleMap[type])}
      width={640}
      okText={t('common.save')}
      cancelText={t('common.cancel')}
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={onClose}
      destroyOnHidden
    >
      {requireStudent && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ marginBottom: 4, color: 'var(--ink-secondary)' }}>
            {t('studentArchiveManage.studentField')}
          </div>
          <StudentSelect
            value={picked?.user_id ?? null}
            initialStudent={picked}
            placeholder={t('studentArchiveManage.studentSearchPlaceholder')}
            onChange={(_uid, next) => setPicked(next ?? null)}
          />
        </div>
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={initialValues}
        preserve={false}
        style={{ maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 }}
      >
        {renderFields()}
      </Form>
    </Modal>
  )
}
