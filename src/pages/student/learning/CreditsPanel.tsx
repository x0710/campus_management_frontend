import DataTransfer from '../../../components/transfer/DataTransfer'
import { EditOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Empty, InputNumber, Modal, Progress, Skeleton, Space, Statistic } from 'antd'
import ResponsiveTable, { type ListColumn } from '../../../components/ResponsiveTable'
import { useQueryResult } from '../../../hooks/useQueryResult'
import axios from 'axios'
import { useState } from 'react'

import { extractErrorReason } from '../../../api/common'
import { getLearningCredits, setLearningCreditGoal } from '../../../api/learning'
import type { CreditProgress } from '../../../api/types/learning'
import ErrorState from '../../../components/ErrorState'
import { CREDIT_TARGET_MAX, CREDIT_TARGET_MIN } from '../../../config/learning'
import { useT } from '../../../i18n'

/** 学分进度面板 */
export default function CreditsPanel() {
  const t = useT()
  const { message } = AntdApp.useApp()
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalDraft, setGoalDraft] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const { data: credits, loading, error, refresh } = useQueryResult(getLearningCredits)

  const earned = Number(credits?.earned_credit ?? 0)
  const target = credits?.target_credit ? Number(credits.target_credit) : null
  const percent =
    target && target > 0 ? Math.min(100, Math.round((earned / target) * 100)) : 0

  const saveGoal = async () => {
    setSaving(true)
    try {
      await setLearningCreditGoal({
        target_credit: goalDraft === null ? null : String(goalDraft),
      })
      message.success(t('learningCenter.goalSaved'))
      setGoalOpen(false)
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSaving(false)
    }
  }

  const columns: ListColumn<CreditProgress['categories'][number]>[] = [
    {
      title: t('learningCenter.colCourseType'),
      dataIndex: 'course_type',
      key: 'course_type',
      render: (value: string) => t(`learningCenter.courseType_${value}`),
    },
    {
      title: t('learningCenter.colEarned'),
      dataIndex: 'earned_credit',
      key: 'earned_credit',
      width: 140,
    },
    {
      title: t('learningCenter.colPassedCourses'),
      dataIndex: 'passed_courses',
      key: 'passed_courses',
      width: 140,
    },
  ]

  if (loading) return <Skeleton active paragraph={{ rows: 5 }} />
  if (error) return <ErrorState message={error} onRetry={refresh} />
  if (!credits) return <Empty description={t('common.noData')} />

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div className="learning-credit-overview">
        <Progress
          type="dashboard"
          percent={percent}
          size={150}
          strokeColor="#2f54eb"
          format={() => (
            <span className="learning-credit-ring">
              <strong>{credits.earned_credit}</strong>
              <span>/ {target ?? '—'}</span>
            </span>
          )}
        />
        <div className="learning-credit-stats">
          <Statistic title={t('learningCenter.earnedCredit')} value={credits.earned_credit} />
          <Statistic
            title={t('learningCenter.targetCredit')}
            value={credits.target_credit ?? '—'}
          />
          <Statistic
            title={t('learningCenter.remainingCredit')}
            value={credits.remaining_credit ?? '—'}
          />
          <DataTransfer name={['分类学分', 'Credits by category']} rows={credits.categories}
            fields={{ course_type: '课程类型', earned_credit: '已获学分', passed_courses: '通过课程数' }} />
          <Button icon={<EditOutlined />} onClick={() => {
            setGoalDraft(target)
            setGoalOpen(true)
          }}>
            {t('learningCenter.setGoal')}
          </Button>
        </div>
      </div>
      <ResponsiveTable
        loading={false}
        rowKey="course_type"
        size="small"
        columns={columns}
        dataSource={credits.categories}
        pagination={false}
        locale={{ emptyText: t('common.noData') }}
      />
      <Modal
        title={t('learningCenter.setGoalTitle')}
        open={goalOpen}
        onCancel={() => setGoalOpen(false)}
        onOk={() => void saveGoal()}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <p className="learning-goal-hint">{t('learningCenter.setGoalHint')}</p>
        <InputNumber
          min={CREDIT_TARGET_MIN}
          max={CREDIT_TARGET_MAX}
          value={goalDraft}
          onChange={setGoalDraft}
          style={{ width: '100%' }}
          placeholder={t('learningCenter.goalPlaceholder')}
        />
      </Modal>
    </Space>
  )
}
