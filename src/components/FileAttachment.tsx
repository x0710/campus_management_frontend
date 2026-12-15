/**
 * 按文件 ID 展示附件（可复用）。
 *
 * 职责：
 * - 通过 GET /api/files/{id} 读取 Blob 判断文件类型；
 * - 图片直接内联展示（antd Image 自带点击查看大图），并提供下载按钮；
 * - 非图片文件仅提供下载按钮，避免把二进制内容塞进页面。
 * 样式沿用 antd 主题 token，自动适配夜间模式。
 */
import { DownloadOutlined } from '@ant-design/icons'
import { Button, Image, Space, Spin, Typography } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { downloadFile, fetchFileBlob } from '../api/file'
import { useErrorFeedback } from '../composables/useErrorFeedback'
import { useT } from '../i18n'

const { Text } = Typography

/**
 * 按文件 ID 展示/下载附件。
 * @param fileId 类型：number | null；默认值：无；是否必填：必填；null 表示无附件
 * @returns 类型：Element
 */
export default function FileAttachment({ fileId }: { fileId: number | null }) {
  const t = useT()
  const reportError = useErrorFeedback()
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (fileId === null) {
      setImageUrl(null)
      setLoading(false)
      setFailed(false)
      return
    }
    let cancelled = false
    let objectUrl: string | null = null
    setLoading(true)
    setFailed(false)
    setImageUrl(null)
    fetchFileBlob(fileId)
      .then((blob) => {
        if (cancelled) return
        if (blob.type.startsWith('image/')) {
          objectUrl = URL.createObjectURL(blob)
          setImageUrl(objectUrl)
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [fileId])

  const handleDownload = useCallback(async () => {
    if (fileId === null) return
    setDownloading(true)
    try {
      await downloadFile(fileId)
    } catch (err) {
      reportError(err)
    } finally {
      setDownloading(false)
    }
  }, [fileId, reportError])

  if (fileId === null) return <Text type="secondary">—</Text>
  if (loading) return <Spin size="small" />

  return (
    <Space orientation="vertical" size={4} align="start">
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt={t('common.attachment')}
          width={120}
          height={120}
          style={{ objectFit: 'cover', borderRadius: 6 }}
        />
      ) : null}
      {failed ? <Text type="warning">{t('common.attachmentLoadFailed')}</Text> : null}
      <Button
        type="link"
        size="small"
        icon={<DownloadOutlined />}
        loading={downloading}
        onClick={() => void handleDownload()}
      >
        {t('common.attachment')}
      </Button>
    </Space>
  )
}
