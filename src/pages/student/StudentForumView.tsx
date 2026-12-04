/**
 * 学生端「校园论坛」独立页面。
 *
 * 主页论坛区只展示最近 3 条帖子，点击「进入论坛」后进入本页浏览完整列表。
 * 数据来源：GET /api/happywall/posts（支持分类筛选与服务端分页）。
 * 有 happywall.post.create 权限时可点击「发布帖子」打开弹窗，调用 POST /api/happywall/posts 发布；
 * 发布成功后强制刷新列表并回到「全部」第一页。点击任意帖子进入帖子详情页查看正文与评论。
 */
import {
  ArrowLeftOutlined,
  MessageOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Switch,
  Tabs,
  Tag,
} from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { extractErrorReason } from '../../api/common'
import { createHappywallPost, queryHappywallPosts } from '../../api/happywall'
import type {
  HappywallPostCategory,
  HappywallPostDto,
} from '../../api/types/happywall'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_CATEGORY_COLORS,
  HAPPYWALL_NICKNAME_MAX,
  HAPPYWALL_PERMISSIONS,
  HAPPYWALL_POST_CATEGORIES,
  HAPPYWALL_POST_CONTENT_MAX,
  HAPPYWALL_SENTENCE_CONTENT_MAX,
  STUDENT_FORUM_PAGE_SIZE,
  STUDENT_FORUM_ROUTE,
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

/** 分类筛选值：all 表示不筛选 */
type CategoryFilter = HappywallPostCategory | 'all'

/** 发布帖子表单值 */
interface PostFormValues {
  category: HappywallPostCategory
  content: string
  nickname?: string
  anonymous: boolean
}

/** StudentForumView 组件。
 * @returns 类型：Element
 */
export default function StudentForumView() {
  const t = useT()
  const navigate = useNavigate()
  const locale = useSettingsStore((s) => s.locale)
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const basePath = getPortalPath(portalKey)

  const [category, setCategory] = useState<CategoryFilter>('all')
  const [page, setPage] = useState(1)
  const [posts, setPosts] = useState<HappywallPostDto[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false)

  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const { can } = useUserPermissions()
  // 未设置校园墙昵称时，后端要求提交昵称
  const { requiresNickname } = useHappywallNickname()
  const canCreatePost = can(HAPPYWALL_PERMISSIONS.createPost)

  // 发布帖子弹窗
  const [composerOpen, setComposerOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form] = Form.useForm<PostFormValues>()
  const formCategory = Form.useWatch('category', form) ?? 'daily'
  const contentMax =
    formCategory === 'sentence'
      ? HAPPYWALL_SENTENCE_CONTENT_MAX
      : HAPPYWALL_POST_CONTENT_MAX

  const load = useCallback(async () => {
    const force = forceRef.current
    forceRef.current = false
    setLoading(true)
    setError(null)
    try {
      const result = await queryHappywallPosts(
        {
          page,
          page_size: STUDENT_FORUM_PAGE_SIZE,
          ...(category === 'all' ? {} : { category }),
        },
        force,
      )
      setPosts(result.data ?? [])
      setTotal(result.total ?? 0)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      setError(extractErrorReason(err, t))
    } finally {
      setLoading(false)
    }
  }, [category, page, t])

  useEffect(() => {
    void load()
  }, [load, reloadKey])

  /** 切换分类时回到第一页 */
  const changeCategory = (next: string) => {
    setCategory(next as CategoryFilter)
    setPage(1)
  }

  /** 刷新当前分类（绕过会话缓存） */
  const refresh = () => {
    forceRef.current = true
    setReloadKey((key) => key + 1)
  }

  /** 打开发布弹窗：默认使用当前筛选分类和匿名发布（不使用业务数据填充） */
  const openComposer = () => {
    form.setFieldsValue({
      category: category === 'all' ? 'daily' : category,
      content: '',
      nickname: '',
      anonymous: true,
    })
    setComposerOpen(true)
  }

  /** 发布帖子：成功后切换到「全部」第一页并强制刷新，确保能看到新帖子 */
  const submitPost = async () => {
    let values: PostFormValues
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    const nickname = values.nickname?.trim() ?? ''
    if (requiresNickname && !nickname) {
      message.warning(t('studentHome.nicknameRequired'))
      return
    }
    setSubmitting(true)
    try {
      await createHappywallPost({
        category: values.category,
        content: values.content.trim(),
        anonymous: values.anonymous,
        ...(nickname ? { nickname } : {}),
      })
      message.success(t('studentHome.postCreated'))
      setComposerOpen(false)
      form.resetFields()
      // 新帖子按 ID 倒序展示，切回全部并回到第一页
      setCategory('all')
      setPage(1)
      forceRef.current = true
      setReloadKey((key) => key + 1)
    } catch (err) {
      reportError(err)
    } finally {
      setSubmitting(false)
    }
  }

  const backHome = () => {
    navigate(`${basePath}/${STUDENT_HOME_MODULE_KEY}`)
  }

  const openPost = (postId: number) => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}/${postId}`)
  }

  return (
    <div className="student-view student-forum-view">
      <section className="panel-card student-forum-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <MessageOutlined />
            {t('studentHome.forumTitle')}
          </h3>
          <div className="student-forum-actions">
            <Button icon={<ArrowLeftOutlined />} onClick={backHome}>
              {t('studentHome.backHome')}
            </Button>
            {canCreatePost && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openComposer}>
                {t('studentHome.postCreate')}
              </Button>
            )}
            <HappywallNicknameButton />
            <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          <Tabs
            className="student-forum-tabs"
            activeKey={category}
            onChange={changeCategory}
            items={[
              { key: 'all', label: t('studentHome.forumAll') },
              ...HAPPYWALL_POST_CATEGORIES.map((value) => ({
                key: value,
                label: t(`studentHome.category_${value}`),
              })),
            ]}
          />

          {error ? (
            <ErrorState message={error} onRetry={refresh} />
          ) : loading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : posts.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.forumEmpty')}
            />
          ) : (
            <>
              <div className="student-forum-summary">
                {t('studentHome.forumPosts', { count: total })}
              </div>
              <ul className="student-forum-list">
                {posts.map((post) => (
                  <li key={post.id}>
                    <button
                      type="button"
                      className="student-forum-item"
                      onClick={() => openPost(post.id)}
                    >
                      <div className="student-forum-meta">
                        <Tag color={HAPPYWALL_CATEGORY_COLORS[post.category]}>
                          {t(`studentHome.category_${post.category}`)}
                        </Tag>
                        <span className="student-forum-author">
                          {post.nickname || t('studentHome.anonymous')}
                        </span>
                        <span className="student-forum-time">
                          {formatDateTime(post.created_at, locale)}
                        </span>
                        {post.resolved && (
                          <Tag color="green">{t('studentHome.resolved')}</Tag>
                        )}
                      </div>
                      <p className="student-forum-content">{post.content}</p>
                      <div className="student-forum-foot">
                        <span>
                          {t('studentHome.reactions', {
                            count:
                              post.hugs + post.understands + post.cheers + post.sames,
                          })}
                        </span>
                        <span className="student-forum-detail">
                          {t('studentHome.viewDetail')}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
              {total > STUDENT_FORUM_PAGE_SIZE && (
                <div className="student-forum-pagination">
                  <Pagination
                    current={page}
                    pageSize={STUDENT_FORUM_PAGE_SIZE}
                    total={total}
                    showSizeChanger={false}
                    showQuickJumper
                    showTotal={(count) =>
                      t('studentHome.forumTotal', { count })
                    }
                    onChange={(nextPage) => setPage(nextPage)}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* 发布帖子弹窗：分类、正文、匿名开关；未设置校园墙昵称时补填昵称 */}
      <Modal
        title={t('studentHome.postCreateTitle')}
        open={composerOpen}
        onCancel={() => {
          if (!submitting) setComposerOpen(false)
        }}
        onOk={() => void submitPost()}
        okText={t('studentHome.postSubmit')}
        cancelText={t('common.cancel')}
        confirmLoading={submitting}
        forceRender
        width={560}
      >
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            name="category"
            label={t('studentHome.postCategory')}
            rules={[{ required: true, message: t('studentHome.postCategoryRequired') }]}
          >
            <Select
              options={HAPPYWALL_POST_CATEGORIES.map((value) => ({
                value,
                label: t(`studentHome.category_${value}`),
              }))}
            />
          </Form.Item>
          <Form.Item
            name="content"
            label={t('studentHome.postContent')}
            rules={[
              { required: true, whitespace: true, message: t('studentHome.postContentRequired') },
              { max: contentMax, message: t('studentHome.postContentMax', { max: contentMax }) },
            ]}
          >
            <Input.TextArea
              rows={5}
              maxLength={contentMax}
              showCount
              placeholder={
                formCategory === 'sentence'
                  ? t('studentHome.postContentPlaceholderSentence')
                  : t('studentHome.postContentPlaceholder')
              }
            />
          </Form.Item>
          {requiresNickname && (
            <Form.Item
              name="nickname"
              label={t('studentHome.nicknameLabel')}
              extra={t('studentHome.nicknameHint')}
              rules={[
                { required: true, whitespace: true, message: t('studentHome.nicknameRequired') },
                { max: HAPPYWALL_NICKNAME_MAX, message: t('studentHome.nicknameMax') },
              ]}
            >
              <Input
                maxLength={HAPPYWALL_NICKNAME_MAX}
                placeholder={t('studentHome.nicknamePlaceholder')}
              />
            </Form.Item>
          )}
          <Form.Item
            name="anonymous"
            label={t('studentHome.postAnonymous')}
            valuePropName="checked"
            extra={t('studentHome.postAnonymousHint')}
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
