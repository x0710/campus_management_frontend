import { App, Form, Input, Modal, TreeSelect } from 'antd'
import { useRef, useState } from 'react'
import { createOrganization, updateOrganization } from '../api/organizations'
import type { OrganizationInfo } from '../api/types/organizations'
import { useErrorFeedback } from '../composables/useErrorFeedback'
import { useT } from '../i18n'

export type OrganizationEditTarget =
  | { mode: 'create'; parentId: number | null }
  | { mode: 'edit'; org: OrganizationInfo }

type Fields = Pick<OrganizationInfo, 'code' | 'name' | 'parent_id'>

interface Props {
  target: OrganizationEditTarget
  organizations: OrganizationInfo[]
  onClose: () => void
  onSaved: (parentId: number | null) => Promise<void>
}

export default function OrganizationEditorModal({ target, organizations, onClose, onSaved }: Props) {
  const t = useT()
  const { message } = App.useApp()
  const reportError = useErrorFeedback()
  const [form] = Form.useForm<Fields>()
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const creating = target.mode === 'create'

  async function save(values: Fields) {
    if (pending.current) return
    pending.current = true
    setSaving(true)
    const body = { code: values.code.trim(), name: values.name.trim(), parent_id: values.parent_id ?? null }
    try {
      if (creating) await createOrganization(body)
      else await updateOrganization(target.org.id, body)
      message.success(t(creating ? 'adminOrg.createSuccess' : 'adminOrg.updateSuccess'))
      onClose()
      await onSaved(body.parent_id)
    } catch (error) {
      reportError(error)
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <Modal open title={t(creating ? 'adminOrg.newOrg' : 'adminOrg.editOrg')}
      okText={t('adminOrg.save')} cancelText={t('approval.cancel')}
      confirmLoading={saving} onOk={() => form.submit()} onCancel={() => { if (!pending.current) onClose() }}>
      <Form form={form} layout="vertical" style={{ marginTop: 12 }}
        initialValues={creating ? { parent_id: target.parentId } : target.org} onFinish={save}>
        <Form.Item name="name" label={t('adminOrg.fieldName')}
          rules={[{ required: true, whitespace: true, message: t('adminOrg.nameRequired') }]}>
          <Input maxLength={64} />
        </Form.Item>
        <Form.Item name="code" label={t('adminOrg.fieldCode')}
          rules={[{ required: true, whitespace: true, message: t('adminOrg.codeRequired') }]}>
          <Input maxLength={32} />
        </Form.Item>
        <Form.Item name="parent_id" label={t('adminOrg.fieldParent')}>
          <TreeSelect treeData={organizations.map(org => ({ value: org.id, title: `${org.name}（${org.code}）` }))}
            treeDefaultExpandAll allowClear showSearch treeNodeFilterProp="title"
            placeholder={t('adminOrg.parentPlaceholder')} />
        </Form.Item>
      </Form>
    </Modal>
  )
}
