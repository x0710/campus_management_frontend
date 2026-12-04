/**
 * 登录页：
 * 提供用户名密码登录、记住用户名、语言切换和主题切换。
 * 整屏以 login-background.png 作背景，登录表单收进靠右的卡片（登录小窗），避免遮挡背景主体。
 * 登录成功后写入登录态，并跳转到 CAMPUS_PATH 角色解析页；
 * 已登录用户访问本页时直接重定向到 CAMPUS_PATH。
 * 由其他页面（如角色解析页在后端未启动时）跳转而来时，读取路由 state 中的 loginError
 * 并展示失败原因（含状态码），便于定位问题。
 */

import ThemeMenu from '../components/ThemeMenu'
import { CAMPUS_PATH } from '../config/routes'
import { BRANDING, appNameOf } from '../config/branding'
import {
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Button, Checkbox, Dropdown, Form, Input } from 'antd'
import type { MenuProps } from 'antd'
import axios from 'axios'
import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import ErrorState from '../components/ErrorState'
import { login } from '../api/auth'
import { extractErrorReason } from '../api/common'
import { CAS_LOGIN_URL, REMEMBERED_USERNAME_KEY } from '../config/auth'
import { useT } from '../i18n'
import { useAuthStore } from '../store/auth'
import { useSettingsStore } from '../store/settings'
import { useLoginSuccess } from '../composables/useLoginSuccess'
import {
  clearRememberedPassword,
  readRememberedPassword,
  saveRememberedPassword,
} from '../utils/rememberedPassword'

interface LoginFormValues {
  username: string
  password: string
  remember: boolean
}

/** LoginPage 组件。
 * @returns 类型：Element
 */
export default function LoginPage() {
  const t = useT()
  const [form] = Form.useForm<LoginFormValues>()
  const location = useLocation()
  // 其他页面跳转过来时携带的失败原因（如角色解析页遇到后端未启动）
  const routeError = (location.state as { loginError?: string } | null)?.loginError ?? null
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(routeError)
  // 仅读取仍在有效期内的密码（一天），用于首次渲染时预填。
  const [rememberedPassword] = useState(() => readRememberedPassword())
  // 预填的密码禁止明文展示；用户手动改动密码框后恢复「小眼睛」，方便核对自己输入的内容。
  const [passwordEdited, setPasswordEdited] = useState(false)

  const token = useAuthStore((s) => s.token)
  const completeLogin = useLoginSuccess()

  const locale = useSettingsStore((s) => s.locale)
  const setLocale = useSettingsStore((s) => s.setLocale)

  // 已登录用户访问 LOGIN_PATH 时直接进入角色解析页
  if (token) {
    return <Navigate to={CAMPUS_PATH} replace />
  }

  const localeItems: MenuProps['items'] = [
    { key: 'zh', label: '中文' },
    { key: 'en', label: 'English' },
  ]

  const onFinish = async (values: LoginFormValues) => {
    if (submitting) return
    setSubmitting(true)
    setErrorMsg(null)
    try {
      const res = await login({ username: values.username.trim(), password: values.password })
      try {
        if (values.remember) {
          localStorage.setItem(REMEMBERED_USERNAME_KEY, res.user)
        } else {
          localStorage.removeItem(REMEMBERED_USERNAME_KEY)
        }
      } catch {
        // 浏览器禁止本地存储时仍允许登录。
      }
      // 登录成功后在有效期（一天）内预填密码，失败不影响登录。
      saveRememberedPassword(values.password)
      completeLogin(res, 'password', values.password)
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status
        if (status === 401) {
          // 已保存的旧密码可能在别处被修改，清除后由用户重新输入。
          clearRememberedPassword()
          // 保留状态码，便于区分「密码错误 401 / 账号被禁用 403 / 后端异常」（代码要求 9）
          setErrorMsg(`${t('login.errBadCredentials')}（HTTP 401）`)
        } else if (status === 403) {
          setErrorMsg(`${t('login.errDisabled')}（HTTP 403）`)
        } else if (!err.response) {
          // 网络不可达：展示含后端不可达说明的完整提示
          setErrorMsg(extractErrorReason(err, t))
        } else {
          setErrorMsg(`${t('login.errGeneric')}（HTTP ${status}）`)
        }
      } else {
        setErrorMsg(t('login.errGeneric'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  let rememberedUser: string | null = null
  try {
    rememberedUser = localStorage.getItem(REMEMBERED_USERNAME_KEY)
  } catch {
    // 无法读取时使用空用户名。
  }

  return (
    // login-page--<项目> 由展示配置决定登录页版式与背景（见 src/config/branding/）
    <div className={`login-page login-page--${BRANDING.loginLayout}`}>
      {/* 左上角校名标识，叠在背景板之上 */}
      <img className="login-brand" src={`${import.meta.env.BASE_URL}logo2.svg`} alt="井冈山大学" />

      <div className="login-top-actions">
        <Dropdown
          trigger={['click']}
          menu={{
            items: localeItems,
            selectable: true,
            selectedKeys: [locale],
            onClick: ({ key }: { key: string }) => setLocale(key as 'zh' | 'en'),
          }}
        >
          <Button type="text" size="small">
            {locale === 'zh' ? '中' : 'EN'}
          </Button>
        </Dropdown>
        <ThemeMenu compact />
      </div>

      {/* 登录小窗：桌面端位于纪念碑右侧留白区，窄屏回归居中 */}
      <main className="login-panel">
        <div className="login-panel-inner">
          <div className="login-logo">
            <SafetyCertificateOutlined />
          </div>

          <p className="login-app-name">{appNameOf(locale)}</p>

          <div className="login-heading">
            <h2>{t('login.welcome')}</h2>
            <p>{t('login.hint')}</p>
          </div>

          {errorMsg && (
            <ErrorState message={errorMsg} className="login-alert" />
          )}

          <Form<LoginFormValues>
            form={form}
            layout="vertical"
            size="large"
            requiredMark={false}
            initialValues={{
              username: rememberedUser ?? '',
              password: rememberedPassword ?? '',
              remember: true,
            }}
            onFinish={onFinish}
            disabled={submitting}
            onValuesChange={(changed) => {
              setErrorMsg(null)
              if (Object.hasOwn(changed, 'password')) setPasswordEdited(true)
            }}
          >
            <Form.Item
              name="username"
              rules={[
                { required: true, whitespace: true, message: t('login.userRequired') },
                { max: 64, message: t('login.userTooLong') },
              ]}
            >
              <Input
                prefix={<UserOutlined className="field-icon" />}
                placeholder={t('login.username')}
                autoComplete="username"
                allowClear
              />
            </Form.Item>

            <Form.Item name="password" rules={[{ required: true, message: t('login.passRequired') }]}>
              <Input.Password
                prefix={<LockOutlined className="field-icon" />}
                placeholder={t('login.password')}
                autoComplete="current-password"
                /* 自动预填的密码不提供明文切换；手动输入后允许查看，复制 / 剪切始终阻止。 */
                visibilityToggle={passwordEdited || !rememberedPassword}
                onCopy={(e) => e.preventDefault()}
                onCut={(e) => e.preventDefault()}
              />
            </Form.Item>

            <Form.Item name="remember" valuePropName="checked" className="remember-item">
              <Checkbox>{t('login.remember')}</Checkbox>
            </Form.Item>

            <Form.Item className="submit-item">
              <Button type="primary" htmlType="submit" block loading={submitting}>
                {submitting ? t('login.submitting') : t('login.submit')}
              </Button>
            </Form.Item>
          </Form>

          <Button block size="large" icon={<SafetyCertificateOutlined />}
            href={CAS_LOGIN_URL} disabled={submitting}>
            {t('login.casLogin')}
          </Button>

          <p className="login-tips">{t('login.tips')}</p>
        </div>
      </main>

      <footer className="login-footer">
        © {new Date().getFullYear()} {appNameOf(locale)}
      </footer>
    </div>
  )
}
