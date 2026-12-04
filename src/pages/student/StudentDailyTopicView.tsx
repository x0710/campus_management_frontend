/**
 * 学生端「每日话题」独立页面。
 *
 * 主页只展示当天话题摘要，点击「查看话题」后进入本页查看完整话题与全部回答。
 * 数据来源：
 * - GET /api/happywall/daily-topics/today 今日话题；
 * - GET /api/happywall/daily-topics/{id}/answers 话题回答（分页）；
 * - POST /api/happywall/daily-topics/{id}/answers 发表回答（需 happywall.daily_answer.create，每人每题仅一条）。
 *
 * 页面标题与刷新按钮固定，回答列表在卡片体内滚动；接口失败时展示含状态码的错误提示并可重试。
 */
import {
  ArrowLeftOutlined,
  EditOutlined,
  MessageOutlined,
  ReloadOutlined,
  SendOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Input,
  Pagination,
  Skeleton,
  Tag,
} from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { extractErrorReason } from '../../api/common'
import {
  createHappywallDailyAnswer,
  deleteHappywallDailyAnswer,
  getHappywallTodayDailyTopic,
  queryHappywallDailyAnswers,
} from '../../api/happywall'
import type {
  HappywallDailyAnswerDto,
  HappywallDailyTopicDto,
} from '../../api/types/happywall'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_PERMISSIONS,
  STUDENT_DAILY_ANSWER_PAGE_SIZE,
  STUDENT_HOME_MODULE_KEY,
} from '../../config/studentHome'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useHappywallNickname } from '../../composables/useHappywallNickname'
import { useUserPermissions } from '../../composables/useUserPermissions'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { formatDateTime } from '../../utils/datetime'
import { useSettingsStore } from '../../store/settings'
import ErrorState from '../../components/ErrorState'
import HappywallNicknameButton from '../../components/HappywallNicknameButton'

/** StudentDailyTopicView 组件。
 * @returns 类型：Element
 */
export default function StudentDailyTopicView() {
  const t = useT()
  const navigate = useNavigate()
  const locale = useSettingsStore((s) => s.locale)
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const basePath = getPortalPath(portalKey)

  const [topic, setTopic] = useState<HappywallDailyTopicDto | null>(null)
  const [topicLoading, setTopicLoading] = useState(true)
  const [topicError, setTopicError] = useState<string | null>(null)

  const [answers, setAnswers] = useState<HappywallDailyAnswerDto[]>([])
  const [answerTotal, setAnswerTotal] = useState(0)
  const [answersLoading, setAnswersLoading] = useState(false)
  const [answersError, setAnswersError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  // 手动刷新时绕过会话缓存，确保看到最新回答
  const [reloadKey, setReloadKey] = useState(0)
  const forceAnswersRef = useRef(false)

  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const { can } = useUserPermissions()
  // 未设置校园墙昵称时，后端要求提交昵称
  const { requiresNickname } = useHappywallNickname()
  const canAnswer = can(HAPPYWALL_PERMISSIONS.createDailyAnswer)
  const canDeleteAnswer = can(HAPPYWALL_PERMISSIONS.deleteDailyAnswer)
  // 修改 = 删除旧回答 + 重新发布，因此两个权限都需要
  const canEditAnswer = canAnswer && canDeleteAnswer

  // 回答表单：默认匿名（后端 anonymous 默认 true）
  const [answerDraft, setAnswerDraft] = useState('')
  const [answerNickname, setAnswerNickname] = useState('')
  const [answerAnonymous, setAnswerAnonymous] = useState(true)
  const [answerSubmitting, setAnswerSubmitting] = useState(false)
  // 正在修改的本人回答；null 表示新增回答
  const [editingAnswer, setEditingAnswer] = useState<HappywallDailyAnswerDto | null>(null)
  // 点击「修改我的回答」时跨页查找本人回答
  const [editSearching, setEditSearching] = useState(false)

  /** 加载今日话题；force=true 时绕过会话缓存 */
  const loadTopic = useCallback(
    async (force = false) => {
      setTopicLoading(true)
      setTopicError(null)
      try {
        setTopic(await getHappywallTodayDailyTopic(force))
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setTopicError(extractErrorReason(err, t))
      } finally {
        setTopicLoading(false)
      }
    },
    [t],
  )

  useEffect(() => {
    void loadTopic()
  }, [loadTopic])

  // 话题就绪后加载回答；翻页 / 刷新时重新请求
  useEffect(() => {
    if (!topic) return
    let cancelled = false
    const force = forceAnswersRef.current
    forceAnswersRef.current = false
    setAnswersLoading(true)
    setAnswersError(null)
    queryHappywallDailyAnswers(
      topic.id,
      { page, page_size: STUDENT_DAILY_ANSWER_PAGE_SIZE },
      force,
    )
      .then((result) => {
        if (cancelled) return
        setAnswers(result.data ?? [])
        setAnswerTotal(result.total ?? 0)
      })
      .catch((err: unknown) => {
        if (cancelled || (axios.isAxiosError(err) && err.response?.status === 401)) return
        setAnswersError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (!cancelled) setAnswersLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [topic, page, reloadKey, t])

  /** 刷新话题与回答（绕过缓存） */
  const refresh = () => {
    setPage(1)
    forceAnswersRef.current = true
    setReloadKey((key) => key + 1)
    void loadTopic(true)
  }

  /**
   * 提交今日话题回答：新增时直接发布；修改时先删除旧回答再重新发布
   * （后端未提供回答更新接口，删除自己的旧回答后可重新提交）。
   * 成功后重新拉取话题（刷新 has_answered）与回答列表。
   */
  const submitAnswer = async () => {
    if (!topic || answerSubmitting) return
    const content = answerDraft.trim()
    const nickname = answerNickname.trim()
    if (!content) {
      message.warning(t('studentHome.dailyAnswerRequired'))
      return
    }
    if (requiresNickname && !nickname) {
      message.warning(t('studentHome.nicknameRequired'))
      return
    }
    const editing = editingAnswer
    setAnswerSubmitting(true)
    try {
      if (editing) {
        try {
          await deleteHappywallDailyAnswer(editing.id)
        } catch (err) {
          // 上次删除已成功但后续发布失败时，重试会得到 404，可继续重新发布
          if (!(axios.isAxiosError(err) && err.response?.status === 404)) throw err
        }
      }
      await createHappywallDailyAnswer(topic.id, {
        content,
        anonymous: answerAnonymous,
        ...(nickname ? { nickname } : {}),
      })
      message.success(
        t(editing ? 'studentHome.dailyAnswerEditSuccess' : 'studentHome.dailyAnswerSuccess'),
      )
      setAnswerDraft('')
      setEditingAnswer(null)
      // 强制刷新回答列表，并重新拉取话题以更新 has_answered / 回答数
      forceAnswersRef.current = true
      setPage(1)
      await loadTopic(true)
    } catch (err) {
      reportError(err)
    } finally {
      setAnswerSubmitting(false)
    }
  }

  /**
   * 进入修改回答：先在当前页查找本人回答，找不到时按 100 条/页跨页查找。
   *
   * @returns 类型：Promise<void>；默认值：无；是否必填：无
   */
  const startEditAnswer = async () => {
    if (!topic || editSearching) return
    setEditSearching(true)
    try {
      let mine = answers.find((answer) => answer.is_mine) ?? null
      const pageSize = 100
      for (let pageNo = 1; !mine; pageNo += 1) {
        const result = await queryHappywallDailyAnswers(
          topic.id,
          { page: pageNo, page_size: pageSize },
          true,
        )
        mine = result.data.find((answer) => answer.is_mine) ?? null
        if (mine || result.data.length === 0 || pageNo * pageSize >= result.total) break
      }
      if (!mine) {
        message.warning(t('studentHome.dailyAnswerEditNotFound'))
        return
      }
      setEditingAnswer(mine)
      setAnswerDraft(mine.content)
      setAnswerNickname('')
    } catch (err) {
      reportError(err)
    } finally {
      setEditSearching(false)
    }
  }

  /** 取消修改：清空草稿并退出编辑态 */
  const cancelEditAnswer = () => {
    setEditingAnswer(null)
    setAnswerDraft('')
    setAnswerNickname('')
  }

  /** 返回学生端主页 */
  const backHome = () => {
    navigate(`${basePath}/${STUDENT_HOME_MODULE_KEY}`)
  }

  return (
    <div className="student-view student-topic-view">
      <section className="panel-card student-topic-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <MessageOutlined />
            {t('studentHome.dailyTitle')}
          </h3>
          <div className="student-topic-actions">
            <Button icon={<ArrowLeftOutlined />} onClick={backHome}>
              {t('studentHome.backHome')}
            </Button>
            <HappywallNicknameButton />
            <Button
              icon={<ReloadOutlined />}
              onClick={refresh}
              loading={topicLoading || answersLoading}
            >
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          {topicLoading ? (
            <Skeleton active paragraph={{ rows: 3 }} />
          ) : topicError ? (
            <ErrorState message={topicError} onRetry={() => void loadTopic(true)} />
          ) : !topic ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <div className="student-topic-empty">
                  <strong>{t('studentHome.dailyNoTopicTitle')}</strong>
                  <span>{t('studentHome.dailyNoTopicDesc')}</span>
                </div>
              }
            >
              <Button onClick={backHome}>{t('studentHome.backHome')}</Button>
            </Empty>
          ) : (
            <>
              <div className="student-topic-question">
                <div className="student-topic-meta">
                  <Tag color="blue">{topic.day}</Tag>
                  {topic.has_answered && (
                    <Tag color="green">{t('studentHome.dailyAnswered')}</Tag>
                  )}
                  <span>
                    {t('studentHome.dailyAnswers', { count: topic.answer_count })}
                  </span>
                </div>
                <p className="student-topic-content">{topic.content}</p>
              </div>

              {/* 回答输入：已参与时默认收起，可通过「修改我的回答」重新编辑 */}
              {topic.has_answered && !editingAnswer ? (
                <div className="student-topic-answered-hint">
                  <span>{t('studentHome.dailyAnsweredHint')}</span>
                  {canEditAnswer && (
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      loading={editSearching}
                      onClick={() => void startEditAnswer()}
                    >
                      {t('studentHome.dailyAnswerEdit')}
                    </Button>
                  )}
                </div>
              ) : (editingAnswer !== null ? canEditAnswer : canAnswer) ? (
                <div className="student-topic-composer">
                  {editingAnswer && (
                    <div className="student-topic-edit-hint">
                      {t('studentHome.dailyAnswerEditHint')}
                    </div>
                  )}
                  {requiresNickname && (
                    <Input
                      value={answerNickname}
                      onChange={(event) => setAnswerNickname(event.target.value)}
                      placeholder={t('studentHome.nicknamePlaceholder')}
                      aria-label={t('studentHome.nicknameLabel')}
                    />
                  )}
                  <Input.TextArea
                    value={answerDraft}
                    onChange={(event) => setAnswerDraft(event.target.value)}
                    rows={3}
                    placeholder={t('studentHome.dailyAnswerPlaceholder')}
                  />
                  <div className="student-composer-foot">
                    <Checkbox
                      checked={answerAnonymous}
                      onChange={(event) => setAnswerAnonymous(event.target.checked)}
                    >
                      {t('studentHome.anonymousAnswer')}
                    </Checkbox>
                    <div className="student-composer-actions">
                      {editingAnswer && (
                        <Button onClick={cancelEditAnswer}>{t('common.cancel')}</Button>
                      )}
                      <Button
                        type="primary"
                        icon={<SendOutlined />}
                        loading={answerSubmitting}
                        onClick={() => void submitAnswer()}
                      >
                        {t(
                          editingAnswer
                            ? 'studentHome.dailyAnswerEditSave'
                            : 'studentHome.dailyAnswerSubmit',
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="student-topic-answers">
                <h4 className="student-topic-answers-title">
                  {t('studentHome.dailyAnswerList')}
                </h4>
                {answersLoading ? (
                  <Skeleton active paragraph={{ rows: 3 }} title={false} />
                ) : answersError ? (
                  <ErrorState
                    message={answersError}
                    onRetry={() => {
                      forceAnswersRef.current = true
                      setReloadKey((key) => key + 1)
                    }}
                  />
                ) : answers.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('studentHome.dailyAnswerEmpty')}
                  />
                ) : (
                  <ul className="student-topic-answer-list">
                    {answers.map((answer) => (
                      <li key={answer.id} className="student-topic-answer">
                        <div className="student-topic-answer-meta">
                          <span className="student-topic-answer-author">
                            {answer.nickname || t('studentHome.anonymous')}
                          </span>
                          <span className="student-topic-answer-time">
                            {formatDateTime(answer.created_at, locale)}
                          </span>
                        </div>
                        <p className="student-topic-answer-content">{answer.content}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {answerTotal > STUDENT_DAILY_ANSWER_PAGE_SIZE && (
                  <div className="student-topic-pagination">
                    <Pagination
                      current={page}
                      pageSize={STUDENT_DAILY_ANSWER_PAGE_SIZE}
                      total={answerTotal}
                      showSizeChanger={false}
                      hideOnSinglePage
                      showTotal={(total) =>
                        t('studentHome.answerTotal', { count: total })
                      }
                      onChange={(nextPage) => setPage(nextPage)}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
