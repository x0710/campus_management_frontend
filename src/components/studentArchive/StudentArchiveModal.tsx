/**
 * 学生档案弹窗（可复用）：按学号拉取学生详情，展示基本信息 + 8 类档案记录页签。
 *
 * 供资料端「综合查询」与「学生档案批量导入」页共用；
 * 内部以学号作为 key 重建内容组件，切换学生时自动清空旧状态；
 * 失败重试传 force=true 绕过会话缓存，确保拿到最新数据（代码要求 25）。
 */
import { Button, Descriptions, Modal, Spin, Tag } from 'antd'
import axios from 'axios'
import { useEffect, useState } from 'react'
import { extractErrorReason } from '../../api/common'
import { getStudent } from '../../api/students'
import type { StudentDetail } from '../../api/types/students'
import {
  STUDENT_STATUS_COLOR,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { normalizeGender } from '../../utils/gender'
import ErrorState from '../ErrorState'
import StudentArchiveTabs from './StudentArchiveTabs'

/**
 * 学生档案弹窗。
 * @param props 类型：{ studentNo: string | null; onClose: () => void }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function StudentArchiveModal({
  studentNo,
  onClose,
}: {
  /** 学号；null 表示关闭弹窗 */
  studentNo: string | null
  /** 关闭弹窗 */
  onClose: () => void
}) {
  const t = useT()
  return (
    <Modal
      open={studentNo !== null}
      title={t('studentRecords.studentDetailTitle')}
      width={1000}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
      onCancel={onClose}
      destroyOnHidden
    >
      {studentNo !== null ? <StudentArchiveContent key={studentNo} studentNo={studentNo} /> : null}
    </Modal>
  )
}

/**
 * 学生档案内容：加载学生详情并渲染档案页签。
 * @param props 类型：{ studentNo: string }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
function StudentArchiveContent({ studentNo }: { studentNo: string }) {
  const t = useT()
  const locale = useSettingsStore((state) => state.locale)
  const [detail, setDetail] = useState<StudentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    getStudent(studentNo, reloadSeq > 0)
      .then((result) => {
        if (!cancelled) setDetail(result)
      })
      .catch((err: unknown) => {
        if (cancelled || (axios.isAxiosError(err) && err.response?.status === 401)) return
        setError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [studentNo, reloadSeq, t])

  if (error) {
    return <ErrorState message={error} onRetry={() => setReloadSeq((seq) => seq + 1)} />
  }

  if (!detail) {
    return (
      <div style={{ minHeight: 160 }}>
        <Spin spinning={loading} />
      </div>
    )
  }

  const genderText = (() => {
    const normalized = normalizeGender(detail.gender)
    if (!normalized) return detail.gender?.trim() || t('common.unknown')
    return t(normalized === 'male' ? 'profile.male' : 'profile.female')
  })()

  return (
    <Spin spinning={loading}>
      <StudentArchiveTabs
        uid={detail.user_id}
        basicInfo={
          <Descriptions
            bordered
            column={2}
            size="small"
            items={[
              {
                key: 'student_no',
                label: t('studentRecords.studentNo'),
                children: detail.student_no,
              },
              {
                key: 'name',
                label: t('studentRecords.name'),
                children: detail.name || '—',
              },
              {
                key: 'gender',
                label: t('studentRecords.gender'),
                children: genderText,
              },
              {
                key: 'status',
                label: t('studentRecords.status'),
                children: (
                  <Tag color={STUDENT_STATUS_COLOR[detail.status] ?? 'default'}>
                    {getStudentStatusLabel(detail.status, t)}
                  </Tag>
                ),
              },
              {
                key: 'enrollment_year',
                label: t('studentRecords.enrollmentYear'),
                children: detail.enrollment_year,
              },
              {
                key: 'graduation_year',
                label: t('studentRecords.graduationYear'),
                children: detail.graduation_year,
              },
              {
                key: 'user_id',
                label: t('studentRecords.userId'),
                children: detail.user_id,
              },
              {
                key: 'created_at',
                label: t('studentRecords.createdAt'),
                children: formatDateTime(detail.created_at, locale),
              },
            ]}
          />
        }
      />
    </Spin>
  )
}
