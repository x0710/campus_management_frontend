/**
 * 校园墙昵称设置按钮 + 弹窗（可复用）。
 *
 * 校园墙的昵称独立于账号真实姓名，用于发帖 / 评论 / 回答时的展示名。
 * 本组件提供统一入口：点击按钮读取 GET /api/happywall/profile 当前昵称，
 * 保存时调用 PUT /api/happywall/profile/nickname（1-24 字，不能清空）。
 * 保存成功后派发昵称更新事件，通知各页面重新判断「是否需要补填昵称」。
 *
 * 权限：仅当当前用户拥有 happywall.profile.update 时渲染入口（代码要求 34）；
 * 权限接口异常时按允许处理，由后端 403 兜底。
 */
import { EditOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Form, Input, Modal, Skeleton } from 'antd'
import { useState } from 'react'

import { getHappywallProfile, updateHappywallNickname } from '../api/happywall'
import { HAPPYWALL_NICKNAME_MAX, HAPPYWALL_PERMISSIONS } from '../config/studentHome'
import { useErrorFeedback } from '../composables/useErrorFeedback'
import { notifyHappywallNicknameUpdated } from '../composables/useHappywallNickname'
import { useUserPermissions } from '../composables/useUserPermissions'
import { useT } from '../i18n'

/** 昵称表单值 */
interface NicknameFormValues {
  nickname: string
}

/**
 * HappywallNicknameButton 组件。
 *
 * @param props.className 类型：string；默认值：无；是否必填：可选（透传给按钮，便于在页头布局）
 * @returns 类型：Element | null；默认值：无；是否必填：无（无权限时不渲染）
 */
export default function HappywallNicknameButton({ className }: { className?: string }) {
  const t = useT()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const { can } = useUserPermissions()
  const [form] = Form.useForm<NicknameFormValues>()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const canUpdate = can(HAPPYWALL_PERMISSIONS.updateNickname)

  /** 打开弹窗并读取当前昵称（force=true 绕过缓存，避免展示改名前旧值） */
  const openModal = async () => {
    setOpen(true)
    setLoading(true)
    try {
      const profile = await getHappywallProfile(true)
      const nickname = profile.nickname ?? ''
      form.setFieldsValue({ nickname })
    } catch (err) {
      reportError(err)
    } finally {
      setLoading(false)
    }
  }

  /** 保存昵称：成功后通知页面刷新昵称状态，并关闭弹窗 */
  const save = async () => {
    let values: NicknameFormValues
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    setSaving(true)
    try {
      await updateHappywallNickname({ nickname: values.nickname.trim() })
      message.success(t('studentHome.nicknameSaved'))
      notifyHappywallNicknameUpdated()
      setOpen(false)
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  if (!canUpdate) return null

  return (
    <>
      <Button className={className} icon={<EditOutlined />} onClick={() => void openModal()}>
        {t('studentHome.nicknameEdit')}
      </Button>
      <Modal
        title={t('studentHome.nicknameEditTitle')}
        open={open}
        onCancel={() => {
          if (!saving) setOpen(false)
        }}
        onOk={() => void save()}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        confirmLoading={saving}
        forceRender
        width={420}
      >
        {loading ? (
          <Skeleton active paragraph={{ rows: 2 }} title={false} />
        ) : (
          <Form form={form} layout="vertical" requiredMark={false}>
            <Form.Item
              name="nickname"
              label={t('studentHome.nicknameLabel')}
              extra={t('studentHome.nicknameEditHint')}
              rules={[
                { required: true, whitespace: true, message: t('studentHome.nicknameRequired') },
                { max: HAPPYWALL_NICKNAME_MAX, message: t('studentHome.nicknameMax') },
              ]}
            >
              <Input
                maxLength={HAPPYWALL_NICKNAME_MAX}
                showCount
                placeholder={t('studentHome.nicknamePlaceholder')}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </>
  )
}
