/**
 * 附件展示（可复用）。
 *
 * 展示规则：
 *   - 图片内联展示缩略图（点击可放大），其他文件展示「附件 N」链接；
 *   - 后端附件接口只认短时令牌，直接写进 <img src> 时一旦令牌过期就是 401，
 *     而浏览器裸请求既没有 JWT 也拿不到错误提示；因此对 /api/files/{id} 类附件
 *     统一先用 axios 取 Blob，再转成 object URL 展示，必要时再换新链接；
 *   - 附件请求的 401 只表示链接失效，不会触发全局退出登录（见 api/http.ts 的软失败配置）。
 *
 * 样式沿用 antd 主题 token，自动适配亮色与夜间模式。
 */
import { Button, Image, Space, Spin, Typography, theme } from 'antd'
import { useEffect, useEffectEvent, useState } from 'react'
import { normalizeFileUrl } from '../config/api'
import { fetchFileBlobByUrl } from '../api/file'
import { fileExtension, parseFileUrl } from '../utils/filePreview'
import { useT } from '../i18n'
import FilePreviewModal, { type PreviewFile } from './FilePreviewModal'

const { Link: TypographyLink, Text } = Typography

/** 组件属性 */
interface Props {
  /** 附件下载地址列表（可选；null/undefined 视为无附件） */
  urls?: string[] | null
  /** 无附件时的占位文案（必填） */
  emptyText: string
  /**
   * 重新签发附件短时链接（可选）。
   * 传了之后，缩略图加载与点击预览前都会重新取一次，
   * 避免长期停留页面后沿用已过期的令牌（5 分钟有效）。
   * @param fileId 文件 ID
   * @returns Promise<string> 新的附件地址
   */
  getFreshUrl?: (fileId: number) => Promise<string>
}

/**
 * 判断是否为后端文件接口地址（/api/files/{id}）。
 * 这类地址需要先鉴权取 Blob，不能直接交给 <img src>。
 * @param url 附件地址（必填）
 * @returns 是否为文件接口地址
 */
function isFileApiUrl(url: string): boolean {
  return parseFileUrl(url).id !== undefined
}

/**
 * 单个附件：图片优先展示缩略图，非图片回退为可点击预览的链接。
 * 文件接口地址先取 Blob 再展示，避免令牌过期时浏览器裸请求 401。
 */
function AttachmentItem({
  url,
  index,
  onPreview,
  getFreshUrl,
}: {
  url: string
  index: number
  onPreview: (url: string, index: number) => void
  getFreshUrl?: (fileId: number) => Promise<string>
}) {
  const t = useT()
  const { token } = theme.useToken()
  const [imageFailed, setImageFailed] = useState(false)
  /** 可直接用于 <img src> 的地址：文件接口为 object URL，外链为原地址 */
  const [displayUrl, setDisplayUrl] = useState<string | null>(isFileApiUrl(url) ? null : url)
  const [loading, setLoading] = useState(isFileApiUrl(url))
  const [loadFailed, setLoadFailed] = useState(false)
  /** 附件加载失败的具体原因（链接缺少令牌等），优先于通用文案 */
  const [errorText, setErrorText] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // 父页面更新时使用最新的签发函数，不重复获取已经展示的附件。
  const sign = useEffectEvent((id: number) => getFreshUrl?.(id))
  const fileId = parseFileUrl(url).id

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    const run = async () => {
      const signed = fileId === undefined ? undefined : await sign(fileId)
      if (cancelled) return
      const target = signed === undefined ? url : normalizeFileUrl(signed)
      if (!target) throw new Error('Empty attachment URL')
      if (!isFileApiUrl(target)) {
        if (!cancelled) setDisplayUrl(target)
        return
      }
      // 文件接口必须带业务接口签发的 token；缺令牌时直接给出明确原因，避免无意义的 401
      if (!parseFileUrl(target).token) {
        if (!cancelled) {
          setErrorText('common.attachmentTokenMissing')
          setLoadFailed(true)
        }
        return
      }
      const blob = await fetchFileBlobByUrl(target)
      if (cancelled) return
      objectUrl = URL.createObjectURL(blob)
      setDisplayUrl(objectUrl)
    }
    void run()
      .catch(() => {
        if (!cancelled) setLoadFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, fileId, attempt])

  if (loading) {
    return (
      <Space orientation="vertical" size={4} align="center">
        <Spin size="small" />
        <Text type="secondary">{`${t('common.attachment')} ${index + 1}`}</Text>
      </Space>
    )
  }

  if (loadFailed || (!displayUrl && !isFileApiUrl(url))) {
    return (
      <Space orientation="vertical" size={4} align="center">
        <Text type="danger">{t(errorText ?? 'common.attachmentLoadFailed')}</Text>
        <Button size="small" onClick={() => {
          setImageFailed(false)
          setErrorText(null)
          setLoadFailed(false)
          setLoading(true)
          setAttempt(n => n + 1)
        }}>{t('common.retry')} · {t('common.attachment')} {index + 1}</Button>
      </Space>
    )
  }

  if (imageFailed || !displayUrl) {
    return (
      <TypographyLink
        onClick={() => onPreview(url, index)}
        title={url}
        style={{ wordBreak: 'break-all', cursor: 'pointer' }}
      >
        {`${t('common.attachment')} ${index + 1}`}
      </TypographyLink>
    )
  }

  return (
    <Space orientation="vertical" size={4} align="center">
      <Image
        src={displayUrl}
        alt={`${t('common.attachment')} ${index + 1}`}
        width={120}
        height={120}
        style={{
          objectFit: 'cover',
          borderRadius: 6,
          border: `1px solid ${token.colorBorderSecondary}`,
          background: token.colorBgContainer,
        }}
        onError={() => setImageFailed(true)}
      />
      <TypographyLink
        onClick={() => onPreview(url, index)}
        title={url}
        style={{ cursor: 'pointer' }}
      >
        {`${t('common.attachment')} ${index + 1}`}
      </TypographyLink>
    </Space>
  )
}

/**
 * 附件列表：图片直接内联展示，其余以链接形式展示
 * @param { urls, emptyText } 类型：Props；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function AttachmentLinks({ urls, emptyText, getFreshUrl }: Props) {
  const t = useT()
  const [preview, setPreview] = useState<PreviewFile | null>(null)
  const list = (urls ?? []).filter((url) => url.trim()).map(normalizeFileUrl)

  if (list.length === 0) {
    return <Text type="secondary">{emptyText}</Text>
  }

  /**
   * 打开附件预览：先按需重新签发链接（避免 5 分钟令牌过期），
   * 再解析 /api/files/{id} 与 token；解析不到 ID 时新窗口打开原地址。
   * @param url 附件地址（必填，已规范化）
   * @param index 附件序号（必填，从 0 开始）
   */
  const openPreview = async (url: string, index: number) => {
    let target = url
    const { id } = parseFileUrl(url)
    if (id !== undefined && getFreshUrl) {
      try {
        target = normalizeFileUrl(await getFreshUrl(id))
      } catch {
        /* 重新签发失败时沿用当前地址，由预览弹窗展示具体错误 */
      }
    }
    const parsed = parseFileUrl(target)
    // 非 /api/files/{id} 的静态地址无法走带 JWT 的 Blob 读取，直接新窗口打开
    if (parsed.id === undefined) {
      window.open(target, '_blank', 'noopener,noreferrer')
      return
    }
    const ext = fileExtension(target)
    setPreview({
      id: parsed.id,
      token: parsed.token,
      url: target,
      name: `${t('common.attachment')} ${index + 1}${ext ? `.${ext}` : ''}`,
    })
  }

  return (
    <>
      <Space wrap size={12} align="start">
        {list.map((url, index) => (
          <AttachmentItem
            key={url}
            url={url}
            index={index}
            onPreview={openPreview}
            getFreshUrl={getFreshUrl}
          />
        ))}
      </Space>
      <FilePreviewModal
        file={preview}
        open={preview !== null}
        onClose={() => setPreview(null)}
      />
    </>
  )
}
