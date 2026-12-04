/**
 * 学生端 - 校园论坛「发布帖子」独立页面。
 *
 * 从论坛列表点击「发布帖子」进入，沿用同一界面壳与侧栏。
 * 表单包含分类、正文（一句话分类最多 100 字，其余 2000 字）、匿名开关、允许评论开关、
 * 附件（先调用 POST /api/files 上传取得文件 ID，再随帖子提交 attachment_ids）与昵称补填。
 * 发布成功调用 POST /api/happywall/posts，随后跳转到新帖子详情，便于继续互动。
 *
 * 权限：happywall.post.create；附件上传额外需要 file.create（上传失败由上传组件提示状态码）。
 */
import { ArrowLeftOutlined, EditOutlined, SendOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Empty,
  Form,
  Input,
  Select,
  Skeleton,
  Switch,
} from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { createHappywallPost } from '../../api/happywall'
import type { HappywallPostCategory } from '../../api/types/happywall'
import AttachmentUploader from '../../components/AttachmentUploader'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_PERMISSIONS,
  HAPPYWALL_POST_CATEGORIES,
  STUDENT_FORUM_ROUTE,
} from '../../config/studentHome'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useHappywallNickname } from '../../composables/useHappywallNickname'
import { useUserPermissions } from '../../composables/useUserPermissions'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'

/** 发布帖子表单值 */
interface PostFormValues {
  category: HappywallPostCategory
  content: string
  nickname?: string
  anonymous: boolean
  comments_enabled: boolean
  attachment_ids?: number[]
}

/**
 * StudentForumCreateView 组件。
 *
 * @returns 类型：Element；默认值：无；是否必填：无
 */
export default function StudentForumCreateView() {
  const t = useT()
  const navigate = useNavigate()
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const basePath = getPortalPath(portalKey)
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const { can, loading: permissionLoading } = useUserPermissions()
  const { requiresNickname } = useHappywallNickname()
  const canCreatePost = can(HAPPYWALL_PERMISSIONS.createPost)

  const [form] = Form.useForm<PostFormValues>()
  const [submitting, setSubmitting] = useState(false)
  const formCategory = Form.useWatch('category', form) ?? 'daily'

  /** 返回论坛列表 */
  const backForum = () => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}`)
  }

  /**
   * 提交帖子：发布成功后跳转新帖子详情页。
   *
   * @param values 类型：PostFormValues；默认值：无；是否必填：必填（表单校验后的值）
   * @returns 类型：Promise<void>；默认值：无；是否必填：无
   */
  const submitPost = async (values: PostFormValues) => {
    const nickname = values.nickname?.trim() ?? ''
    if (requiresNickname && !nickname) {
      message.warning(t('studentHome.nicknameRequired'))
      return
    }
    setSubmitting(true)
    try {
      const postId = await createHappywallPost({
        category: values.category,
        content: values.content.trim(),
        anonymous: values.anonymous,
        comments_enabled: values.comments_enabled,
        ...(nickname ? { nickname } : {}),
        ...(values.attachment_ids && values.attachment_ids.length > 0
          ? { attachment_ids: values.attachment_ids }
          : {}),
      })
      message.success(t('studentHome.postCreated'))
      navigate(`${basePath}/${STUDENT_FORUM_ROUTE}/${postId}`)
    } catch (err) {
      reportError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="student-view student-forum-create-view">
      <section className="panel-card student-forum-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <EditOutlined />
            {t('studentHome.postCreateTitle')}
          </h3>
          <div className="student-forum-actions">
            <Button icon={<ArrowLeftOutlined />} onClick={backForum}>
              {t('studentHome.forumBack')}
            </Button>
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={submitting}
              disabled={!canCreatePost}
              onClick={() => form.submit()}
            >
              {t('studentHome.postSubmit')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          {permissionLoading ? (
            <Skeleton active paragraph={{ rows: 8 }} />
          ) : !canCreatePost ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.postCreateNoPermission')}
            />
          ) : (
            <Form
              form={form}
              layout="vertical"
              requiredMark={false}
              initialValues={{
                category: 'daily',
                content: '',
                anonymous: true,
                comments_enabled: true,
                attachment_ids: [],
              }}
              onFinish={(values) => void submitPost(values)}
            >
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
                ]}
              >
                <Input.TextArea
                  rows={6}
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
                  ]}
                >
                  <Input placeholder={t('studentHome.nicknamePlaceholder')} />
                </Form.Item>
              )}
              <Form.Item
                name="attachment_ids"
                label={t('studentHome.postAttachmentsTitle')}
              >
                <AttachmentUploader />
              </Form.Item>
              <Form.Item
                name="anonymous"
                label={t('studentHome.postAnonymous')}
                valuePropName="checked"
                extra={t('studentHome.postAnonymousHint')}
              >
                <Switch />
              </Form.Item>
              <Form.Item
                name="comments_enabled"
                label={t('studentHome.postCommentsEnabled')}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Form>
          )}
        </div>
      </section>
    </div>
  )
}
