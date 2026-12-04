/**
 * 学生端主页。
 *
 * 页面自上而下分三块：
 * 1. 常用功能：学生可从左侧菜单中自行选择最多 4 个功能，选择结果持久化在 localStorage；
 * 2. 每日话题：展示当天话题摘要与回答数，点击进入独立话题页查看全部回答；
 * 3. 校园论坛：只展示最近少量帖子，点击「进入论坛」或任意帖子进入独立页面查看完整内容。
 *
 * 主页只做摘要展示，不展开全部数据；各区块独立加载与重试，单个接口失败不影响其他区块。
 * 数据来自 /api/happywall 系列接口，并复用 api/cache 的会话缓存减少重复请求。
 */
import {
  AppstoreOutlined,
  CalendarOutlined,
  EditOutlined,
  MessageOutlined,
  RightOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Modal,
  Skeleton,
  Tag,
} from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { extractErrorReason } from '../../api/common'
import {
  getHappywallTodayDailyTopic,
  queryHappywallPosts,
} from '../../api/happywall'
import type {
  HappywallDailyTopicDto,
  HappywallPostDto,
} from '../../api/types/happywall'
import { getMyProfile } from '../../api/users'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_CATEGORY_COLORS,
  STUDENT_DAILY_TOPIC_ROUTE,
  STUDENT_FORUM_ROUTE,
  STUDENT_HOME_FORUM_PREVIEW_LIMIT,
  STUDENT_HOME_MODULE_KEY,
  STUDENT_QUICK_MODULE_DEFAULTS,
  STUDENT_QUICK_MODULE_LIMIT,
} from '../../config/studentHome'
import { getPortal, type PortalModule } from '../../config/portals'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT, type TranslateFn } from '../../i18n'
import { useAuthStore } from '../../store/auth'
import { useSettingsStore } from '../../store/settings'
import { useStudentHomeStore } from '../../store/studentHome'
import { formatDateTime } from '../../utils/datetime'

/** 页面内统一的时间格式化：非法时间由工具函数回退为占位符 */
function formatPostTime(value: string, locale: 'zh' | 'en'): string {
  return formatDateTime(value, locale)
}

/** 帖子分类文案 */
function categoryLabel(t: TranslateFn, category: HappywallPostDto['category']): string {
  return t(`studentHome.category_${category}`)
}

/** 回应的总数量（抱抱 + 我懂 + 加油 + 同感） */
function reactionTotal(post: HappywallPostDto): number {
  return post.hugs + post.understands + post.cheers + post.sames
}

/**
 * 校园墙接口对当前账号不可用（未授权 / 接口未开放）。
 * 主页是聚合入口，权限未开放时按「暂无内容」展示，避免整块区域变成红色报错；
 * 网络错误、服务异常仍展示带状态码的错误提示与重试。
 */
function isContentUnavailable(err: unknown): boolean {
  return (
    axios.isAxiosError(err) &&
    (err.response?.status === 403 || err.response?.status === 404)
  )
}

/** StudentHomeView 组件。
 * @returns 类型：Element
 */
export default function StudentHomeView() {
  const t = useT()
  const navigate = useNavigate()
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const portal = getPortal(portalKey)
  const locale = useSettingsStore((s) => s.locale)
  const username = useAuthStore((s) => s.username)
  /** 当前登录用户的真实姓名（取不到时回退账户名） */
  const [realName, setRealName] = useState<string | null>(null)
  const { message } = AntdApp.useApp()

  // 姓名来自 /users/me（仅需登录，无需 user.read）；失败时静默回退账户名
  useEffect(() => {
    let cancelled = false
    getMyProfile()
      .then((me) => {
        if (!cancelled) setRealName(me.name)
      })
      .catch(() => {
        // 姓名仅用于问候语展示，取不到时不影响主页其他内容
      })
    return () => {
      cancelled = true
    }
  }, [])

  const storedQuickKeys = useStudentHomeStore((s) => s.quickModuleKeys)
  const setQuickModuleKeys = useStudentHomeStore((s) => s.setQuickModuleKeys)

  // 可用菜单项：左侧菜单中实际可点击的功能（已开通 / 预览中，且未隐藏）
  const availableModules = useMemo<PortalModule[]>(
    () =>
      portal
        ? portal.modules.filter(
            (module) =>
              (module.status === 'ready' || module.status === 'preview') &&
              !module.hiddenFromMenu &&
              module.key !== STUDENT_HOME_MODULE_KEY,
          )
        : [],
    [portal],
  )

  // 常用功能：过滤掉当前不存在的历史选择，并限制最多 4 个；全部失效时回退默认项
  const quickModules = useMemo<PortalModule[]>(() => {
    const byKey = new Map(availableModules.map((module) => [module.key, module]))
    const validKeys = storedQuickKeys.filter((key) => byKey.has(key))
    const fallbackKeys =
      validKeys.length > 0
        ? validKeys
        : STUDENT_QUICK_MODULE_DEFAULTS.filter((key) => byKey.has(key))
    return fallbackKeys
      .slice(0, STUDENT_QUICK_MODULE_LIMIT)
      .map((key) => byKey.get(key))
      .filter((module): module is PortalModule => Boolean(module))
  }, [availableModules, storedQuickKeys])

  const [editOpen, setEditOpen] = useState(false)
  const [draftKeys, setDraftKeys] = useState<string[]>([])

  // 每日话题
  const [topic, setTopic] = useState<HappywallDailyTopicDto | null>(null)
  const [topicLoading, setTopicLoading] = useState(true)
  const [topicError, setTopicError] = useState<string | null>(null)

  // 论坛预览
  const [posts, setPosts] = useState<HappywallPostDto[]>([])
  const [postTotal, setPostTotal] = useState(0)
  const [postsLoading, setPostsLoading] = useState(true)
  const [postsError, setPostsError] = useState<string | null>(null)

  const basePath = getPortalPath(portalKey)

  /** 加载今日话题；force=true 时绕过会话缓存 */
  const loadTopic = useCallback(
    async (force = false) => {
      setTopicLoading(true)
      setTopicError(null)
      try {
        setTopic(await getHappywallTodayDailyTopic(force))
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        if (isContentUnavailable(err)) {
          setTopic(null)
          return
        }
        setTopicError(extractErrorReason(err, t))
      } finally {
        setTopicLoading(false)
      }
    },
    [t],
  )

  /** 加载论坛最新帖子；force=true 时绕过会话缓存 */
  const loadPosts = useCallback(
    async (force = false) => {
      setPostsLoading(true)
      setPostsError(null)
      try {
        const result = await queryHappywallPosts(
          { page: 1, page_size: STUDENT_HOME_FORUM_PREVIEW_LIMIT },
          force,
        )
        setPosts(result.data ?? [])
        setPostTotal(result.total ?? 0)
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        if (isContentUnavailable(err)) {
          setPosts([])
          setPostTotal(0)
          return
        }
        setPostsError(extractErrorReason(err, t))
      } finally {
        setPostsLoading(false)
      }
    },
    [t],
  )

  useEffect(() => {
    void loadTopic()
  }, [loadTopic])

  useEffect(() => {
    void loadPosts()
  }, [loadPosts])

  /** 打开常用功能选择弹窗，草稿从当前选择开始 */
  const openEditor = () => {
    setDraftKeys(quickModules.map((module) => module.key))
    setEditOpen(true)
  }

  /** 勾选变化：超过上限时提示并忽略本次勾选 */
  const changeDraftKeys = (values: string[]) => {
    if (values.length > STUDENT_QUICK_MODULE_LIMIT) {
      message.warning(
        t('studentHome.quickLimit', { limit: STUDENT_QUICK_MODULE_LIMIT }),
      )
      return
    }
    setDraftKeys(values)
  }

  /** 保存常用功能选择 */
  const saveQuickModules = () => {
    if (draftKeys.length === 0) {
      message.warning(t('studentHome.quickEmptyHint'))
      return
    }
    setQuickModuleKeys(draftKeys)
    setEditOpen(false)
    message.success(t('studentHome.quickSaved'))
  }

  /** 进入左侧菜单中的某个功能 */
  const openModule = (moduleKey: string) => {
    navigate(`${basePath}/${moduleKey}`)
  }

  /** 进入每日话题独立页面 */
  const openDailyTopic = () => {
    navigate(`${basePath}/${STUDENT_DAILY_TOPIC_ROUTE}`)
  }

  /** 进入校园论坛独立页面 */
  const openForum = () => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}`)
  }

  /** 打开帖子详情页 */
  const openPost = (postId: number) => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}/${postId}`)
  }

  // 优先展示真实姓名，未取到时回退账户名
  const displayName = realName?.trim() || username?.trim() || t('common.unknown')
  const todayLabel = new Date().toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })

  return (
    <div className="student-home">
      {/* 顶部欢迎区 */}
      <section className="student-home-hero">
        <div className="student-home-hero-main">
          <span className="student-home-hero-badge">
            <CalendarOutlined />
            {t('studentHome.today')}
          </span>
          <h2 className="student-home-hero-title">
            {t('studentHome.greeting', { name: displayName })}
          </h2>
          <p className="student-home-hero-desc">{t('studentHome.greetingHint')}</p>
        </div>
        <div className="student-home-hero-date">{todayLabel}</div>
      </section>

      {/* 常用功能：最多 4 个，可从左侧菜单自行选择 */}
      <section className="panel-card student-home-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <AppstoreOutlined />
            {t('studentHome.quickTitle')}
          </h3>
          <Button type="link" icon={<EditOutlined />} onClick={openEditor}>
            {t('studentHome.quickEdit')}
          </Button>
        </header>
        <div className="panel-card-body">
          {quickModules.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.quickEmpty')}
            >
              <Button type="primary" onClick={openEditor}>
                {t('studentHome.quickEdit')}
              </Button>
            </Empty>
          ) : (
            <div className="student-home-quick-grid">
              {quickModules.map((module) => (
                <button
                  type="button"
                  key={module.key}
                  className="student-home-quick-card"
                  onClick={() => openModule(module.key)}
                >
                  <span className="student-home-quick-icon">{module.icon}</span>
                  <span className="student-home-quick-label">
                    {t(`portal.${module.key}`)}
                  </span>
                  <RightOutlined className="student-home-quick-arrow" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 每日话题：只展示话题摘要，点击进入话题页 */}
      <section className="panel-card student-home-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <MessageOutlined />
            {t('studentHome.dailyTitle')}
          </h3>
          <Button type="link" onClick={openDailyTopic}>
            {t('studentHome.dailyMore')}
            <RightOutlined />
          </Button>
        </header>
        <div className="panel-card-body">
          {topicLoading ? (
            <Skeleton active paragraph={{ rows: 2 }} title={false} />
          ) : topicError ? (
            <div className="student-home-inline-error">
              <span>{topicError}</span>
              <Button size="small" onClick={() => void loadTopic(true)}>
                {t('common.retry')}
              </Button>
            </div>
          ) : !topic ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.dailyEmpty')}
            />
          ) : (
            <div className="student-home-daily">
              <div className="student-home-daily-meta">
                <Tag color="blue">{topic.day}</Tag>
                {topic.has_answered && (
                  <Tag color="green">{t('studentHome.dailyAnswered')}</Tag>
                )}
                <span>
                  {t('studentHome.dailyAnswers', { count: topic.answer_count })}
                </span>
              </div>
              <p className="student-home-daily-content">{topic.content}</p>
              <Button type="primary" ghost onClick={openDailyTopic}>
                {t('studentHome.dailyMore')}
                <RightOutlined />
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* 校园论坛：只展示最近几条，点击进入论坛或帖子详情 */}
      <section className="panel-card student-home-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <MessageOutlined />
            {t('studentHome.forumTitle')}
          </h3>
          <Button type="link" onClick={openForum}>
            {t('studentHome.forumMore')}
            <RightOutlined />
          </Button>
        </header>
        <div className="panel-card-body">
          {postsLoading ? (
            <Skeleton active paragraph={{ rows: 3 }} title={false} />
          ) : postsError ? (
            <div className="student-home-inline-error">
              <span>{postsError}</span>
              <Button size="small" onClick={() => void loadPosts(true)}>
                {t('common.retry')}
              </Button>
            </div>
          ) : posts.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.forumEmpty')}
            />
          ) : (
            <>
              <div className="student-home-forum-summary">
                {t('studentHome.forumPosts', { count: postTotal })}
              </div>
              <ul className="student-home-forum-list">
                {posts.map((post) => (
                  <li key={post.id}>
                    <button
                      type="button"
                      className="student-home-forum-item"
                      onClick={() => openPost(post.id)}
                    >
                      <div className="student-home-forum-meta">
                        <Tag color={HAPPYWALL_CATEGORY_COLORS[post.category]}>
                          {categoryLabel(t, post.category)}
                        </Tag>
                        <span className="student-home-forum-author">
                          {post.nickname || t('studentHome.anonymous')}
                        </span>
                        <span className="student-home-forum-time">
                          {formatPostTime(post.created_at, locale)}
                        </span>
                      </div>
                      <p className="student-home-forum-content">{post.content}</p>
                      <div className="student-home-forum-reactions">
                        {t('studentHome.reactions', { count: reactionTotal(post) })}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      {/* 常用功能选择弹窗：从左侧菜单功能中勾选，最多 4 个 */}
      <Modal
        title={t('studentHome.quickEditTitle')}
        open={editOpen}
        onCancel={() => setEditOpen(false)}
        onOk={saveQuickModules}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        okButtonProps={{ disabled: draftKeys.length === 0 }}
        destroyOnHidden
      >
        <p className="student-home-edit-desc">
          {t('studentHome.quickEditDesc', { limit: STUDENT_QUICK_MODULE_LIMIT })}
        </p>
        <div className="student-home-edit-count">
          {t('studentHome.quickCount', {
            count: draftKeys.length,
            limit: STUDENT_QUICK_MODULE_LIMIT,
          })}
        </div>
        <Checkbox.Group
          className="student-home-edit-options"
          value={draftKeys}
          onChange={(values) => changeDraftKeys(values as string[])}
          options={availableModules.map((module) => ({
            value: module.key,
            label: (
              <span className="student-home-edit-option">
                {module.icon}
                {t(`portal.${module.key}`)}
              </span>
            ),
          }))}
        />
      </Modal>
    </div>
  )
}
