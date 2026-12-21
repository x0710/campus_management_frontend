import { useMount } from '../../hooks/hpw/useMount'
import {
  Disc3,
  Search,
  Plus,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  X,
  LayoutGrid,
  MessageCircle,
  CircleHelp,
  Trees,
  BookOpen,
  Coffee,
  SearchCheck,
  Quote,
  CalendarDays,
  FlaskConical,
  Hourglass,
  UserRound,
  Settings2,
  LogOut,
  ShieldCheck,
  Check,
  Menu,
  Send,
  Bell,
  LockKeyhole,
  Trash2,
  AlertCircle,
  Sparkles,
  MoonStar,
  Palette,
} from 'lucide-react'
import CurveLoader from '../../components/hpw/CurveLoader'
import ReturnPublish from '../../components/hpw/ReturnPublish'
import RelicPublish from '../../components/hpw/RelicPublish'
import TsukuyomiPublish from '../../components/hpw/TsukuyomiPublish'
import TsukuyomiMasthead from '../../components/hpw/TsukuyomiMasthead'
import DailyCheckIn from '../../components/hpw/DailyCheckIn'
import UserAvatar from '../../components/hpw/UserAvatar'
import { publicProfileId } from '../../composables/hpw/useSocial'
import { themeId } from '../../config/hpw/themes'
import FloatingPlayer from '../../components/hpw/music/FloatingPlayer'
import {
  playing as playerPlaying,
  playerVisible,
  togglePlayerVisible,
} from '../../components/hpw/music/player'
import WallView from './WallView'
import PostDetailView from './PostDetailView'
import {
  db,
  time,
  storageStatus,
  categories,
  day,
  now,
  nextId,
  active,
  bottleKinds,
  bottleName,
  dateTime,
  chars,
  addPost,
} from '../../store/hpw/data'
import {
  session,
  me,
  requireLogin,
  apiMode,
  loginWithPassword,
  logoutAll,
  bootSession,
} from '../../composables/hpw/useSession'
import { isOfflineDemo } from '../../api/hpw/config'
import {
  wall,
  loadTopics,
  loadPosts,
  publishPost as apiPublishPost,
  readableError,
  loadBottleReplies,
  catchOneBottle,
  throwBottle as throwBottleApi,
  sendBottleReply,
  createCapsule,
  removeCapsule as removeCapsuleApi,
} from '../../store/hpw/wall'
import { loadMyAccount } from '../../store/hpw/profile'
import {
  modal,
  modalError,
  dialog,
  openModal,
  closeModal,
  modalTitle,
  confirmText,
  runConfirm,
  registerUserMenuCloser,
} from '../../composables/hpw/useModal'
import {
  labelNav,
  labelCategory,
  labelSide,
  labelView,
  labelRail,
  labelModal,
} from '../../config/hpw/themes/labels'
import { readDraft, writeDraft, clearDraft } from '../../composables/hpw/useDraft'
import type { View, Category, BottleKind } from '../../types/hpw'
import { type ComponentType, lazy, Suspense, useRef, useEffect, Fragment, createElement } from 'react'
import { reaction, toJS } from 'mobx'
import { clsx } from 'clsx'
import { useField, derived, afterPaint } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

function lazyView<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  return lazy(() => load().catch(viewLoadFailed))
}

function viewLoadFailed(error: unknown) {
  console.error('校园墙页面加载失败', error)
  return {
    default: function LoadError() {
      return (
        <section className="empty-state" role="alert">
          <p>页面加载失败，请检查网络后刷新。</p>
          <button className="button primary" onClick={() => location.reload()}>
            刷新页面
          </button>
        </section>
      )
    },
  }
}

const PublicProfileView = lazyView(() => import('./PublicProfileView'))
const MineView = lazyView(() => import('./MineView'))
const TopicsView = lazyView(() => import('./TopicsView'))
const BottlesView = lazyView(() => import('./BottlesView'))
const CapsulesView = lazyView(() => import('./CapsulesView'))
const SettingsView = lazyView(() => import('./SettingsView'))

const HpwApp = observer(function HpwApp() {
  useEffect(() => {
    publicProfileId.value = /^#profile\/\d+$/.test(location.hash) ? Number(location.hash.split('/')[1]) : null
  }, [])
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const clock = setInterval(() => (time.value = Date.now()), 30000)
    return () => clearInterval(clock)
  }, [])
  const validViews: View[] = ['wall', 'topics', 'bottles', 'capsules', 'mine', 'settings', 'profile']
  const offlineDemo = isOfflineDemo()
  const readView = (): View => {
    const hash = location.hash.slice(1).split('/')[0] as View
    return validViews.includes(hash) ? hash : 'wall'
  }
  const view = useField<View>(readView())
  const mobileMenu = useField(false)
  const searchOpen = useField(false)
  const userMenu = useField(false)
  useEffect(() => {
    registerUserMenuCloser(() => {
      userMenu.value = false
    })
    return () => registerUserMenuCloser(() => {})
  }, [userMenu])
  const category = useField<Category | 'all'>('all')
  const search = useField('')
  const sort = useField('newest')
  const mineFilter = useField('posts')
  const pageSize = useField(6)
  const bottleTab = useField('catch')
  const notice = useField('')
  const toast = (message: string) => {
    notice.value = message
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => (notice.value = ''), 3800)
  }
  const loginName = useField('')
  const loginPassword = useField('')
  const loginError = useField('')
  const loginBusy = useField(false)
  const busy = useField(false)
  /**
   * 视图刚切换时目标面板还没挂载，轮询等它出现再滚动，避免点了没反应。
   */
  function scrollToAnchor(selector: string, tries = 20) {
    const el = document.querySelector(selector) as HTMLElement | null
    if (el) {
      const apply = () => {
        // 留出顶部悬浮导航的高度，别让标题被压在下面
        const top = el.getBoundingClientRect().top + window.scrollY - 92
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      }
      apply()
      // 视图挂载后布局还会再变一次（图片/字体到位），过一会儿补一次，避免落在顶部
      window.setTimeout(apply, 200)
      window.setTimeout(apply, 500)
      return
    }
    if (tries <= 0) return
    window.setTimeout(() => scrollToAnchor(selector, tries - 1), 60)
  }
  function go(target: View, anchor?: string) {
    view.value = target
    location.hash = target
    mobileMenu.value = false
    userMenu.value = false
    search.value = ''
    pageSize.value = 6
    if (anchor) {
      void afterPaint(() => scrollToAnchor(anchor))
      return
    }
    window.scrollTo({ top: 0 })
  }
  function onHashChange() {
    view.value = readView()
    publicProfileId.value = /^#profile\/\d+$/.test(location.hash) ? Number(location.hash.split('/')[1]) : null
    if (modal.value === 'post') void closeModal()
    window.scrollTo({ top: 0 })
  }
  function toggleSearch() {
    searchOpen.value = !searchOpen.value
    afterPaint(() => {
      if (searchOpen.value) document.querySelector<HTMLInputElement>('.header-search input')?.focus()
    })
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      userMenu.value = false
      mobileMenu.value = false
      searchOpen.value = false
    }
    if (
      event.key === '/' &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)
    ) {
      event.preventDefault()
      searchOpen.value = true
      afterPaint(() => document.querySelector<HTMLInputElement>('.header-search input')?.focus())
    }
  }
  const categoryIcons = [LayoutGrid, Coffee, CircleHelp, Trees, BookOpen, MessageCircle, SearchCheck, Quote]
  const nav: { key: View; name: string; icon: typeof LayoutGrid; anchor?: string; bottom?: boolean }[] = [
    { key: 'wall' as View, name: '校园广场', icon: LayoutGrid, bottom: true },
    { key: 'topics' as View, name: '每日话题', icon: CalendarDays, bottom: true },
    { key: 'bottles' as View, name: '漂流瓶', icon: FlaskConical, bottom: true },
    { key: 'capsules' as View, name: '时间胶囊', icon: Hourglass, bottom: true },
    // 第 5 个：外观投影，点进去直达个人设置里的「外观」面板
    { key: 'settings' as View, name: '外观投影', icon: Palette, anchor: '.appearance-panel' },
  ]
  // 手机底部栏空间有限，外观投影只在桌面导航与移动菜单里出现
  const bottomNav = derived(() => nav.filter((item) => item.bottom))
  const currentCategory = derived(() => categories.find((c) => c.key === category.value)!)
  const viewTitle = derived(
    () =>
      ({
        wall: category.value === 'all' ? '校园广场' : currentCategory.value.name,
        topics: '每日话题',
        bottles: '漂流瓶',
        capsules: '时间胶囊',
        mine: '我的校园',
        settings: '个人设置',
        profile: '个人主页',
      })[view.value],
  )
  const description = derived(
    () =>
      ({
        wall: currentCategory.value.description,
        topics: '一个话题，听见不同的你。',
        bottles: '把心事交给偶然，让回应不期而遇。',
        capsules: '留下一段话，在未来的某一天重逢。',
        mine: '你留下的声音，和收到的温柔。',
        settings: '以喜欢的名字，和校园打个招呼。',
        profile: '在校园里，认识同频的朋友。',
      })[view.value],
  )
  const dateLabel = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date())
  const todayTopic = derived(() =>
    apiMode.value ? wall.today : db.topics.find((t) => t.day === day(new Date(time.value))) || null,
  )
  const topicCount = (id: number) =>
    apiMode.value
      ? id === wall.today?.id
        ? wall.todayAnswerCount
        : 0
      : db.answers.filter((a) => a.topic_id === id).length
  /** 月读报头：后端没有全站评论总数，用已加载卡片拿到的评论数汇总（原先拿 wall.total 冒充，等于把帖子数当回复数） */
  const mastheadReplies = derived(() =>
    apiMode.value
      ? Object.values(wall.commentCounts).reduce((sum, count) => sum + (count || 0), 0)
      : db.comments.length,
  )
  // Login
  async function loginAs(id: number) {
    if (loginBusy.value) return
    const person = db.people.find((p) => p.id === id)
    if (!person?.enabled) {
      loginError.value = '这个演示账号已停用'
      return
    }
    loginBusy.value = true
    try {
      if (document.activeElement instanceof HTMLElement && dialog.current?.contains(document.activeElement))
        document.activeElement.blur()
      session.value = id
      await afterPaint()
      await closeModal()
      toast(`你好，${person.nickname}`)
    } finally {
      loginBusy.value = false
    }
  }
  async function login() {
    const name = loginName.value.trim()
    if (!name) {
      loginError.value = '请填写账号'
      return
    }
    // 填了密码就走真实后端；没填密码则按本机演示账号处理。
    if (loginPassword.value) {
      if (loginBusy.value) return
      loginBusy.value = true
      loginError.value = ''
      try {
        await loginWithPassword(name, loginPassword.value)
        loginPassword.value = ''
        await afterPaint()
        await closeModal()
        toast('你好，' + (me.value?.nickname || name))
        void loadTopics()
        void loadPosts(true)
        void loadMyAccount()
      } catch (error) {
        // 登录的 401 是账号/密码错误，不是已登录会话过期。
        loginError.value = error instanceof Error ? error.message : readableError(error)
      } finally {
        loginBusy.value = false
      }
      return
    }
    const existing = db.people.find((p) => p.username === name)
    if (!existing) {
      loginError.value = '需要密码才能登录真实账号；想体验请点下方的本机演示'
      return
    }
    return loginAs(existing.id)
  }
  async function logout() {
    await logoutAll()
    wall.posts = []
    wall.detail = null
    wall.myPosts = []
    wall.answers = []
    wall.answersTopicId = null
    wall.answersLoading = false
    wall.caughtBottle = null
    wall.bottleReplies = []
    userMenu.value = false
    if (['mine', 'settings', 'capsules'].includes(view.value)) go('wall')
    toast(apiMode.value ? '已退出' : '已退出演示账号')
  }
  function openLogin() {
    loginError.value = ''
    void openModal('login')
  }
  // Post detail is a dialog; the list views only ask for a post id.
  const selectedPostId = useField<number | null>(null)
  const selectedTopicId = useField<number | null>(null)
  function openPost(id: number) {
    // API 模式下详情由后端拉取，本地库不一定有这条帖子。
    if (!apiMode.value) {
      const post = db.posts.find((p) => p.id === id)
      if (!post || !active(post)) {
        toast('这条帖子已删除或到期，暂时无法查看')
        return
      }
    }
    selectedPostId.value = id
    void openModal('post')
  }
  // Compose
  const postForm = useField({
    category: 'daily' as Category,
    content: '',
    anonymous: true,
    comments_enabled: true,
    lifetime: 0,
  })
  const postLimit = derived(() => (postForm.value.category === 'sentence' ? 100 : 2000))
  function compose() {
    if (!requireLogin()) return
    postForm.value = readDraft({
      category: (category.value === 'all' ? 'daily' : category.value) as Category,
      content: '',
      anonymous: true,
      comments_enabled: true,
      lifetime: 0,
    })
    void openModal('compose')
  }
  useEffect(
    () =>
      reaction(
        () => toJS(postForm.value),
        (form) => {
          if (modal.value === 'compose') writeDraft(form)
        },
      ),
    [postForm],
  )
  async function publishPost() {
    if (!me.value || busy.value) return
    if (!chars(postForm.value.content) || chars(postForm.value.content) > postLimit.value) {
      modalError.value = `正文需要 1–${postLimit.value} 个字`
      return
    }
    busy.value = true
    try {
      if (apiMode.value) {
        await apiPublishPost({
          category: postForm.value.category,
          content: postForm.value.content.trim(),
          anonymous: postForm.value.anonymous,
          comments_enabled: postForm.value.comments_enabled,
          lifetime: postForm.value.lifetime,
        })
      } else {
        addPost({
          id: nextId(),
          user_id: me.value.id,
          nickname: me.value.nickname,
          category: postForm.value.category,
          content: postForm.value.content.trim(),
          anonymous: postForm.value.anonymous,
          comments_enabled: postForm.value.comments_enabled,
          resolved: false,
          pinned_comment_id: null,
          created_at: now(),
          expires_at: postForm.value.lifetime
            ? new Date(Date.now() + postForm.value.lifetime * 3600000).toISOString()
            : null,
          reactions: {},
        })
      }
      clearDraft()
      await closeModal()
      category.value = 'all'
      go('wall')
      toast(apiMode.value ? '发布成功' : '发布成功，已保存到当前浏览器')
    } catch (error) {
      // 400/401/断网都要回到弹窗里，否则用户只会看到「点了没反应」
      modalError.value = readableError(error)
    } finally {
      busy.value = false
    }
  }
  // 首页发布框：框里直接写、点发布就发（复杂选项仍走 compose 弹窗）
  const wallView = useRef<{ clearDraft: () => void; focusInput: () => void } | null>(null)
  async function quickPost(payload: { content: string; anonymous: boolean; commentsEnabled: boolean }) {
    if (!me.value || busy.value) return
    const text = payload.content.trim()
    if (!text) return
    busy.value = true
    try {
      if (apiMode.value) {
        await apiPublishPost({
          category: 'daily',
          content: text,
          anonymous: payload.anonymous,
          comments_enabled: payload.commentsEnabled,
          lifetime: 0,
        })
      } else {
        addPost({
          id: nextId(),
          user_id: me.value.id,
          nickname: me.value.nickname,
          category: 'daily',
          content: text,
          anonymous: payload.anonymous,
          comments_enabled: payload.commentsEnabled,
          resolved: false,
          pinned_comment_id: null,
          created_at: now(),
          expires_at: null,
          reactions: {},
        })
      }
      category.value = 'all'
      wallView.current?.clearDraft()
      toast(apiMode.value ? '发布成功' : '发布成功，已保存到当前浏览器')
    } catch (error) {
      toast(readableError(error))
    } finally {
      busy.value = false
    }
  }
  // Bottles
  const selectedBottleId = useField<number | null>(null)
  const selectedBottle = derived(() => {
    if (apiMode.value)
      return (
        wall.bottles.find((b) => b.id === selectedBottleId.value) ||
        (wall.caughtBottle?.id === selectedBottleId.value ? wall.caughtBottle : undefined)
      )
    return db.bottles.find((b) => b.id === selectedBottleId.value)
  })
  const bottleReplies = derived(() => {
    if (apiMode.value)
      return wall.bottleReplies
        .map((r) => ({ ...r, user_id: r.is_mine ? (me.value?.id ?? 0) : 0 }))
        .sort((a, b) => b.id - a.id)
    return db.replies
      .filter(
        (r) =>
          r.bottle_id === selectedBottle.value?.id &&
          (selectedBottle.value?.user_id === me.value?.id || r.user_id === me.value?.id),
      )
      .sort((a, b) => b.id - a.id)
  })
  const bottleReply = useField('')
  const bottleForm = useField({
    kind: 'normal' as (typeof bottleKinds)[number]['key'],
    content: '',
    lifetime: 168,
  })
  function openThrow() {
    if (!requireLogin()) return
    void openModal('throw')
  }
  function inspectBottle(id: number) {
    if (!requireLogin()) return
    selectedBottleId.value = id
    bottleReply.value = ''
    if (apiMode.value) void loadBottleReplies(id)
    void openModal('bottle')
  }
  /**
   * 捞一只别人的瓶子。主站模态框里的「回响对话」只对别人的瓶子开放，
   * 而 iframe 里的捞取结果回不到主站，所以这里补一个 App 级入口。
   */
  const catching = useField(false)
  async function catchBottle() {
    if (!requireLogin() || catching.value) return
    catching.value = true
    try {
      if (apiMode.value) {
        const bottle = await catchOneBottle()
        if (!bottle) {
          toast('河道里暂时没有可捞的瓶子')
          return
        }
        inspectBottle(bottle.id)
        return
      }
      const candidates = db.bottles.filter((b) => b.user_id !== me.value?.id && active(b))
      if (!candidates.length) {
        toast('河道里暂时没有别人的瓶子')
        return
      }
      inspectBottle(candidates[Math.floor(Math.random() * candidates.length)].id)
    } catch (error) {
      toast(readableError(error))
    } finally {
      catching.value = false
    }
  }
  async function throwBottle() {
    if (!me.value) return
    if (!chars(bottleForm.value.content) || chars(bottleForm.value.content) > 1000) {
      modalError.value = '瓶子正文需要 1–1000 个字'
      return
    }
    if (
      !Number.isInteger(bottleForm.value.lifetime) ||
      bottleForm.value.lifetime < 1 ||
      bottleForm.value.lifetime > 168
    ) {
      modalError.value = '有效期需要 1–168 小时的整数'
      return
    }
    if (apiMode.value) {
      if (busy.value) return
      busy.value = true
      try {
        await throwBottleApi({
          kind: bottleForm.value.kind,
          content: bottleForm.value.content.trim(),
          lifetime: bottleForm.value.lifetime,
        })
        bottleForm.value.content = ''
        await closeModal()
        bottleTab.value = 'mine'
        toast('瓶子已投放，愿它遇到一个愿意倾听的人')
      } catch (error) {
        modalError.value = readableError(error)
      } finally {
        busy.value = false
      }
      return
    }
    db.bottles.push({
      id: nextId(),
      user_id: me.value.id,
      kind: bottleForm.value.kind,
      content: bottleForm.value.content.trim(),
      created_at: now(),
      expires_at: new Date(Date.now() + bottleForm.value.lifetime * 3600000).toISOString(),
      catches: {},
    })
    bottleForm.value.content = ''
    void closeModal()
    bottleTab.value = 'mine'
    toast('瓶子已投放，愿它遇到一个愿意倾听的人')
  }
  async function replyBottle() {
    if (!me.value || !selectedBottle.value) return
    if (selectedBottle.value.user_id === me.value.id || !active(selectedBottle.value)) {
      modalError.value = '只能回复自己捞过且尚未过期的他人瓶子'
      return
    }
    if (!chars(bottleReply.value) || chars(bottleReply.value) > 500) {
      modalError.value = '回复需要 1–500 个字'
      return
    }
    if (apiMode.value) {
      if (busy.value) return
      busy.value = true
      try {
        await sendBottleReply(selectedBottle.value.id, bottleReply.value.trim())
        bottleReply.value = ''
        modalError.value = ''
        toast('回复已送达')
      } catch (error) {
        modalError.value = readableError(error)
      } finally {
        busy.value = false
      }
      return
    }
    db.replies.push({
      id: nextId(),
      bottle_id: selectedBottle.value.id,
      user_id: me.value.id,
      content: bottleReply.value.trim(),
      created_at: now(),
    })
    bottleReply.value = ''
    modalError.value = ''
    toast('回复已送达')
  }
  // Capsules
  const capsuleForm = useField({ title: '', content: '', unlock: '' })
  const selectedCapsuleId = useField<number | null>(null)
  const ownCapsules = derived(() =>
    apiMode.value
      ? wall.capsules
      : db.capsules.filter((c) => c.user_id === me.value?.id).sort((a, b) => b.id - a.id),
  )
  const selectedCapsule = derived(() => ownCapsules.value.find((c) => c.id === selectedCapsuleId.value))
  const isUnlocked = (capsule: { unlock_at: string; unlocked?: boolean }) =>
    capsule.unlocked ?? Date.parse(capsule.unlock_at) <= time.value
  function localDateTime(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  }
  const capsuleMin = derived(() => localDateTime(new Date(time.value + 60000)))
  function newCapsule() {
    if (!requireLogin()) return
    capsuleForm.value = {
      title: '',
      content: '',
      unlock: localDateTime(new Date(Date.now() + 30 * 86400000)),
    }
    void openModal('capsule')
  }
  async function saveCapsule() {
    if (!me.value) return
    const { title, content, unlock } = capsuleForm.value
    const target = new Date(unlock).getTime()
    if (!chars(title) || chars(title) > 80 || !chars(content) || chars(content) > 2000) {
      modalError.value = '标题需要 1–80 字，正文需要 1–2000 字'
      return
    }
    if (!Number.isFinite(target) || target <= Date.now() || target > Date.now() + 1825 * 86400000) {
      modalError.value = '请选择未来五年内的开启时间'
      return
    }
    if (apiMode.value) {
      if (busy.value) return
      busy.value = true
      try {
        await createCapsule({
          title: title.trim(),
          content: content.trim(),
          unlock_at: new Date(target).toISOString(),
        })
        await closeModal()
        toast('时间胶囊已封存')
      } catch (error) {
        modalError.value = readableError(error)
      } finally {
        busy.value = false
      }
      return
    }
    db.capsules.push({
      id: nextId(),
      user_id: me.value.id,
      title: title.trim(),
      content: content.trim(),
      unlock_at: new Date(target).toISOString(),
      created_at: now(),
    })
    void closeModal()
    toast('时间胶囊已封存到当前浏览器')
  }
  function inspectCapsule(id: number) {
    selectedCapsuleId.value = id
    void openModal('capsule-detail')
  }
  async function removeCapsule() {
    if (!selectedCapsuleId.value) return
    const id = selectedCapsuleId.value
    if (apiMode.value) {
      try {
        await removeCapsuleApi(id)
        selectedCapsuleId.value = null
        await closeModal()
        toast('胶囊已删除')
      } catch (error) {
        toast(readableError(error))
      }
      return
    }
    db.capsules = db.capsules.filter((c) => c.id !== id)
    selectedCapsuleId.value = null
    void closeModal()
    toast('胶囊已删除')
  }
  const oldPassword = useField('')
  const newPassword = useField('')
  function changePassword() {
    if (!oldPassword.value || chars(newPassword.value) < 6) {
      modalError.value = '填写旧密码，新演示密码至少 6 位'
      return
    }
    oldPassword.value = ''
    newPassword.value = ''
    void closeModal()
    toast('已演示修改流程；本地模式不存储或验证真实密码')
  }
  useMount(() => {
    void (async () => {
      window.addEventListener('hashchange', onHashChange)
      window.addEventListener('keydown', onKeyDown)
      await bootSession()
      if (apiMode.value) {
        void loadTopics()
        void loadPosts(true)
        void loadMyAccount()
      }
    })()
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('keydown', onKeyDown)
      clearTimeout(noticeTimer.current)
    }
  })

  return (
    <>
      <div
        data-view={view.value}
        className="app-shell"
        onClick={() => {
          userMenu.value = false
        }}
      >
        <div aria-hidden="true" className="theme-stage">
          <i className="ts-bg" />
          <i className="ts-fx" />
          <i className="ts-figure" />
          <i className="ts-vignette" />
        </div>
        <div aria-hidden="true" className="frog-cast">
          <i className="fc-a" />
          <i className="fc-b" />
          <i className="fc-c" />
        </div>
        <header className="site-header">
          <div className="header-inner">
            <a
              href="#wall"
              aria-label="校园墙首页"
              className="brand"
              onClick={(event) => {
                event.preventDefault()
                go('wall')
              }}
            >
              {themeId.value === 'orbis' ? (
                <MoonStar size={32} strokeWidth={1.5} />
              ) : (
                <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                  <path d="M4 6h10v9H4zM18 6h10v9H18zM4 19h10v7H4zM18 19h10v7H18z" fill="currentColor" />
                  <path
                    d="M2 2h7M2 2v7M30 30h-7M30 30v-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>
              )}
              <span>
                {themeId.value === 'frog' ? '奶娃广场' : '校园墙'}
                <small>
                  {themeId.value === 'orbis'
                    ? '月读 · TSUKUYOMI'
                    : themeId.value === 'frog'
                      ? 'WAWA PLAZA'
                      : 'CAMPUS WALL'}
                </small>
              </span>
            </a>
            <nav aria-label="主导航" className="desktop-nav">
              {nav.map((item) => (
                <button
                  key={item.key}
                  data-en={labelNav[item.key]}
                  className={clsx({ active: view.value === item.key })}
                  onClick={() => {
                    go(item.key, item.anchor)
                  }}
                >
                  {item.name}
                </button>
              ))}
            </nav>
            <button
              aria-label="打开帖子搜索"
              aria-expanded={searchOpen.value}
              className="icon-button mobile-search-toggle"
              onClick={(event) => {
                event.stopPropagation()
                toggleSearch()
              }}
            >
              <Search size={20} />
            </button>
            <label className={clsx('header-search', { 'search-open': searchOpen.value })}>
              <Search size={17} />
              <input
                value={search.value}
                onChange={(event) => {
                  search.value = event.currentTarget.value
                }}
                aria-label="搜索帖子"
                placeholder="搜索校园里的声音"
                onFocus={() => {
                  if (!['wall', 'mine'].includes(view.value)) go('wall')
                }}
              />
              <kbd>/</kbd>
            </label>
            <button
              aria-pressed={playerVisible.value}
              aria-label={playerVisible.value ? '隐藏播放器' : '显示播放器'}
              title={playerVisible.value ? '隐藏播放器' : '显示播放器'}
              className={clsx('player-toggle', {
                playing: playerPlaying.value,
                hidden: !playerVisible.value,
              })}
              onClick={(event) => {
                event.stopPropagation()
                togglePlayerVisible()
              }}
            >
              <Disc3 size={17} />
            </button>
            <div
              className="account-area"
              onClick={(event) => {
                event.stopPropagation()
              }}
            >
              <span className={clsx('demo-label', { online: apiMode.value })}>
                <span />
                {apiMode.value ? '已连接' : '本地演示'}
              </span>
              {!me.value ? (
                <button
                  className="login-button"
                  onClick={() => {
                    openLogin()
                  }}
                >
                  登录 / 体验
                </button>
              ) : (
                <button
                  aria-expanded={userMenu.value}
                  className="account-button"
                  onClick={() => {
                    userMenu.value = !userMenu.value
                  }}
                >
                  <UserAvatar userId={me.value.id} nickname={me.value.nickname} className="avatar-small" />
                  <ChevronDown size={14} />
                </button>
              )}
              {userMenu.value && me.value ? (
                <div className="user-menu">
                  <strong>{me.value.nickname}</strong>
                  <small>@{me.value.username}</small>
                  <button
                    onClick={() => {
                      go('mine')
                    }}
                  >
                    <UserRound size={16} />
                    我的校园
                  </button>
                  <button
                    onClick={() => {
                      go('settings')
                    }}
                  >
                    <Settings2 size={16} />
                    个人设置
                  </button>
                  <button
                    onClick={() => {
                      logout()
                    }}
                  >
                    <LogOut size={16} />
                    {apiMode.value ? '退出登录' : '退出演示账号'}
                  </button>
                </div>
              ) : null}
            </div>
            <button
              aria-label="打开导航"
              aria-expanded={mobileMenu.value}
              className="icon-button mobile-menu-button"
              onClick={(event) => {
                event.stopPropagation()
                mobileMenu.value = !mobileMenu.value
              }}
            >
              <Menu size={22} />
            </button>
          </div>
        </header>
        {mobileMenu.value ? (
          <nav aria-label="移动导航" className="mobile-menu">
            {nav.map((item) => (
              <button
                key={item.key}
                data-en={labelNav[item.key]}
                onClick={() => {
                  go(item.key, item.anchor)
                }}
              >
                {createElement(item.icon, { size: 18 })}
                {item.name}
              </button>
            ))}
            <button
              onClick={() => {
                go('mine')
              }}
            >
              <UserRound size={18} />
              我的校园
            </button>
            <button
              onClick={() => {
                go('settings')
              }}
            >
              <Settings2 size={18} />
              个人设置
            </button>
          </nav>
        ) : null}
        {themeId.value === 'orbis' ? (
          <TsukuyomiMasthead
            posts={apiMode.value ? wall.total : db.posts.filter((p) => active(p)).length}
            replies={mastheadReplies.value}
          />
        ) : null}
        <div className="page-grid">
          <aside className="sidebar">
            <div className="sidebar-heading">
              发现校园<span>EXPLORE</span>
            </div>
            <nav aria-label="帖子分类">
              {categories.map((item, index) => (
                <button
                  key={item.key}
                  data-en={labelCategory[item.key]}
                  className={clsx('side-link', {
                    active: view.value === 'wall' && category.value === item.key,
                  })}
                  onClick={() => {
                    category.value = item.key
                    go('wall')
                  }}
                >
                  {createElement(categoryIcons[index], { size: 18 })}
                  <span>{item.name}</span>
                  {view.value === 'wall' && category.value === item.key ? (
                    <ChevronRight size={13} className="side-arrow" />
                  ) : null}
                </button>
              ))}
            </nav>
            <div className="side-divider" />
            <button
              data-en={labelSide.mine}
              className={clsx('side-link', { active: view.value === 'mine' })}
              onClick={() => {
                go('mine')
              }}
            >
              <UserRound size={18} />
              我的校园
            </button>
            <button
              data-en={labelSide.settings}
              className={clsx('side-link', { active: view.value === 'settings' })}
              onClick={() => {
                go('settings')
              }}
            >
              <Settings2 size={18} />
              个人设置
            </button>
            <div className="sidebar-footer">
              <span className="mini-mark">校园墙 · Campus Wall</span>
              <p>
                校园很大，
                <br />
                这里离你很近。
              </p>
              <button
                onClick={() => {
                  openModal('help')
                }}
              >
                {apiMode.value ? '关于校园墙' : '关于演示'} <ArrowUpRight size={13} />
              </button>
              <small>{apiMode.value ? '内容存储在校园服务器' : '数据仅存当前浏览器'}</small>
            </div>
          </aside>
          <main className="main-content">
            <header data-en={labelView[view.value]} className="page-title">
              <div>
                <h1
                  className={clsx({
                    'relic-title':
                      themeId.value === 'relic' && view.value === 'wall' && category.value === 'all',
                  })}
                >
                  {themeId.value === 'relic' && view.value === 'wall' && category.value === 'all' ? (
                    <Fragment>
                      <span className="sr-only">{viewTitle.value}</span>
                      <img
                        src={import.meta.env.BASE_URL + 'themes/relic/plaza-brush-title.avif'}
                        alt=""
                        aria-hidden="true"
                        width="263"
                        height="88"
                      />
                    </Fragment>
                  ) : (
                    <Fragment>{viewTitle.value}</Fragment>
                  )}
                </h1>
                <p>{description.value}</p>
              </div>
              {view.value === 'wall' ? (
                <span className="page-date">
                  {dateLabel}
                  <span>每一天，都有新鲜事。</span>
                </span>
              ) : null}
              {view.value === 'capsules' ? (
                <button
                  className="button primary compact"
                  onClick={() => {
                    if (view.value === 'capsules') newCapsule()
                    else openThrow()
                  }}
                >
                  <Plus size={17} />
                  {view.value === 'capsules' ? '写一枚胶囊' : '投放瓶子'}
                </button>
              ) : null}
            </header>
            <Suspense
              fallback={
                <p role="status">
                  <CurveLoader /> 正在加载…
                </p>
              }
            >
              {view.value === 'wall' ? (
                <WallView
                  ref={wallView}
                  category={category.value}
                  onCategoryChange={(value) => {
                    category.value = value
                  }}
                  sort={sort.value}
                  onSortChange={(value) => {
                    sort.value = value
                  }}
                  pageSize={pageSize.value}
                  onPageSizeChange={(value) => {
                    pageSize.value = value
                  }}
                  search={search.value}
                  onOpenPost={openPost}
                  onCompose={compose}
                  onQuickPost={quickPost}
                  onClearSearch={() => {
                    search.value = ''
                  }}
                  onToast={toast}
                  onActivity={() => {
                    go('mine')
                  }}
                />
              ) : view.value === 'profile' ? (
                <PublicProfileView userId={publicProfileId.value} onOpenPost={openPost} onToast={toast} />
              ) : view.value === 'mine' && me.value ? (
                <MineView
                  mineFilter={mineFilter.value}
                  onMineFilterChange={(value) => {
                    mineFilter.value = value
                  }}
                  pageSize={pageSize.value}
                  onPageSizeChange={(value) => {
                    pageSize.value = value
                  }}
                  sort={sort.value}
                  search={search.value}
                  onOpenPost={openPost}
                  onCompose={compose}
                  onClearSearch={() => {
                    search.value = ''
                  }}
                  onGo={go}
                  onToast={toast}
                />
              ) : view.value === 'topics' ? (
                <TopicsView
                  selectedTopicId={selectedTopicId.value}
                  onSelectedTopicIdChange={(value) => {
                    selectedTopicId.value = value
                  }}
                  onOpenTopic={() => {
                    go('topics')
                  }}
                  onToast={toast}
                />
              ) : view.value === 'bottles' ? (
                <BottlesView
                  bottleTab={bottleTab.value}
                  onBottleTabChange={(value) => {
                    bottleTab.value = value
                  }}
                  onOpenBottle={inspectBottle}
                  onCatchBottle={catchBottle}
                  onToast={toast}
                />
              ) : view.value === 'capsules' && me.value ? (
                <CapsulesView onOpenCapsule={inspectCapsule} onNewCapsule={newCapsule} />
              ) : view.value === 'settings' && me.value ? (
                <SettingsView onLogout={logout} onToast={toast} />
              ) : (
                <section className="empty-state">
                  <UserRound size={36} />
                  <h2>登录后，开启你的校园生活</h2>
                  <p>用校园账号登录可连接真实后端；也可以只填账号进入本机演示。</p>
                  <button
                    className="button primary"
                    onClick={() => {
                      openLogin()
                    }}
                  >
                    登录 / 体验
                  </button>
                </section>
              )}
            </Suspense>
            {storageStatus.failed && !apiMode.value ? (
              <p role="alert" className="storage-error">
                <AlertCircle size={16} />
                浏览器暂时无法保存本机数据，收藏、草稿和签到可能丢失。
              </p>
            ) : null}
          </main>
          <aside className="right-rail">
            <DailyCheckIn
              onActivity={() => {
                go('mine')
              }}
            />
            {themeId.value === 'return' ? (
              <ReturnPublish onCompose={compose} />
            ) : themeId.value === 'relic' ? (
              <RelicPublish onCompose={compose} />
            ) : themeId.value === 'orbis' ? (
              <TsukuyomiPublish onCompose={compose} />
            ) : null}
            <section className="daily-topic panel">
              <div data-en={labelRail.topic} className="section-heading">
                <h2>
                  <CalendarDays size={17} />
                  今日话题
                </h2>
                <span>{day().slice(5).replace('-', ' / ')}</span>
              </div>
              <span aria-hidden="true" className="topic-quote">
                “
              </span>
              <h3>{todayTopic.value?.content || '今天的话题正在准备中'}</h3>
              {todayTopic.value ? (
                <div className="topic-peers">
                  {topicCount(todayTopic.value.id) ? <span className="mini-avatar">{'匿'}</span> : null}
                  <small>{topicCount(todayTopic.value.id)} 位同学参与</small>
                </div>
              ) : null}
              <button
                className="topic-join"
                onClick={() => {
                  selectedTopicId.value = null
                  go('topics')
                }}
              >
                {todayTopic.value ? '说说你的答案' : '回顾往期话题'}
                <ArrowUpRight size={17} />
              </button>
            </section>
            <section className="rail-discover">
              <div data-en={labelRail.encounter} className="section-heading">
                <h2>偶遇一点不同</h2>
                <Sparkles size={15} />
              </div>
              <button
                onClick={() => {
                  go('bottles')
                }}
              >
                <FlaskConical size={24} strokeWidth={1.4} />
                <span>
                  <strong>漂流瓶</strong>
                  <small>捞起一段陌生的心事</small>
                </span>
                <ArrowUpRight size={16} />
              </button>
              <button
                onClick={() => {
                  go('capsules')
                }}
              >
                <Hourglass size={24} strokeWidth={1.4} />
                <span>
                  <strong>时间胶囊</strong>
                  <small>与未来的自己约个时间</small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            </section>
            <section className="rail-notice panel">
              <div data-en={labelRail.notice} className="section-heading">
                <h2>
                  <Bell size={16} />
                  校园墙小约定
                </h2>
              </div>
              <p>
                友善表达，尊重不同。
                <br />
                保护自己，也保护他人的隐私。
              </p>
              <button
                className="text-button"
                onClick={() => {
                  openModal('help')
                }}
              >
                了解社区与演示说明 <ChevronRight size={14} />
              </button>
            </section>
            <div className="rail-footer">
              <span>校园的故事，由你续写。</span>
              <small>{apiMode.value ? '已连接校园服务器' : '本机演示数据'}</small>
            </div>
          </aside>
        </div>
        <FloatingPlayer />
        <nav aria-label="底部导航" className="bottom-nav">
          {bottomNav.value.map((item) => (
            <button
              key={item.key}
              data-en={labelNav[item.key]}
              className={clsx({ active: view.value === item.key })}
              onClick={() => {
                go(item.key, item.anchor)
              }}
            >
              {createElement(item.icon, { size: 20 })}
              <span>{item.name}</span>
            </button>
          ))}
          <button
            data-en={labelNav.mine}
            className={clsx({ active: view.value === 'mine' })}
            onClick={() => {
              go('mine')
            }}
          >
            <UserRound size={20} />
            <span>我的</span>
          </button>
        </nav>
        {notice.value ? (
          <div role="status" className="toast">
            <Check size={17} />
            {notice.value}
          </div>
        ) : null}
        <dialog
          ref={dialog}
          className={clsx('modal', { 'post-modal': modal.value === 'post' })}
          onCancel={(event) => {
            event.preventDefault()
            closeModal()
          }}
          onClick={(event) => {
            if (event.target === dialog.current) void closeModal()
          }}
        >
          {modal.value ? (
            <div className="modal-inner">
              <header data-en={labelModal[modal.value]} className="modal-header">
                <h2>{modalTitle.value}</h2>
                <button
                  aria-label="关闭弹窗"
                  className="icon-button"
                  onClick={() => {
                    closeModal()
                  }}
                >
                  <X size={20} />
                </button>
              </header>
              <div className="modal-body">
                {modal.value === 'login' ? (
                  <Fragment>
                    <p className="modal-intro">
                      {offlineDemo
                        ? '这是离线体验版：所有内容都是本机示例，不连接后端。'
                        : '用校园墙账号登录，或进入本机演示。'}
                    </p>
                    {!offlineDemo ? (
                      <div className="demo-info">
                        <ShieldCheck size={18} />
                        <span>填账号和密码即连接真实后端；只填账号则进入本机演示，不会发送任何凭据。</span>
                      </div>
                    ) : (
                      <div className="demo-info">
                        <Sparkles size={18} />
                        <span>
                          双击就能看的版本，不需要安装任何环境；发布、评论等操作只保存在你自己浏览器里。
                        </span>
                      </div>
                    )}
                    {!offlineDemo ? (
                      <form
                        autoComplete="off"
                        className="stack-form"
                        onSubmit={(event) => {
                          event.preventDefault()
                          login()
                        }}
                      >
                        <label>
                          账号
                          <input
                            value={loginName.value}
                            onChange={(event) => {
                              loginName.value = event.currentTarget.value
                            }}
                            placeholder="学号或用户名"
                            autoComplete="username"
                          />
                        </label>
                        <label>
                          密码<span className="label-note">（真实账号必填）</span>
                          <input
                            value={loginPassword.value}
                            onChange={(event) => {
                              loginPassword.value = event.currentTarget.value
                            }}
                            type="password"
                            autoComplete="current-password"
                          />
                        </label>
                        {loginError.value ? (
                          <p role="alert" className="form-error">
                            {loginError.value}
                          </p>
                        ) : null}
                        <button type="submit" disabled={loginBusy.value} className="button primary full">
                          {loginBusy.value ? '登录中…' : loginPassword.value ? '登录' : '进入演示'}
                        </button>
                      </form>
                    ) : null}
                    <div className="demo-accounts">
                      <span>本机演示（不连后端）</span>
                      <button
                        type="button"
                        disabled={loginBusy.value}
                        onClick={() => {
                          loginAs(1)
                        }}
                      >
                        学生账号 <ArrowRight size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={loginBusy.value}
                        onClick={() => {
                          loginAs(5)
                        }}
                      >
                        管理员账号 <ArrowRight size={15} />
                      </button>
                    </div>
                  </Fragment>
                ) : modal.value === 'post' && selectedPostId.value ? (
                  <PostDetailView postId={selectedPostId.value} onToast={toast} />
                ) : modal.value === 'compose' ? (
                  <form
                    className="stack-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      publishPost()
                    }}
                  >
                    <div className="writing-as">
                      <UserAvatar userId={me.value?.id} />
                      <div>
                        <strong>{me.value?.nickname}</strong>
                        <small>
                          {postForm.value.anonymous ? '将以“匿名作者”展示' : '将展示当前校园昵称'}
                        </small>
                      </div>
                    </div>
                    <label>
                      选择分类
                      <select
                        value={postForm.value.category}
                        onChange={(event) => {
                          postForm.value.category = event.currentTarget.value as Category
                        }}
                      >
                        {categories.slice(1).map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      想分享的内容
                      <textarea
                        value={postForm.value.content}
                        onChange={(event) => {
                          postForm.value.content = event.currentTarget.value
                        }}
                        rows={8}
                        placeholder="写下此刻想分享的事…"
                        maxLength={postLimit.value}
                      />
                    </label>
                    <div
                      className={clsx('char-count', {
                        danger: chars(postForm.value.content) > postLimit.value,
                      })}
                    >
                      {chars(postForm.value.content)} / {postLimit.value}
                      <span>草稿自动保存在本机</span>
                    </div>
                    <div className="form-inline wrap">
                      <label className="check-label">
                        <input
                          checked={postForm.value.anonymous}
                          onChange={(event) => {
                            postForm.value.anonymous = event.currentTarget.checked
                          }}
                          type="checkbox"
                        />
                        匿名发布
                      </label>
                      <label className="check-label">
                        <input
                          checked={postForm.value.comments_enabled}
                          onChange={(event) => {
                            postForm.value.comments_enabled = event.currentTarget.checked
                          }}
                          type="checkbox"
                        />
                        允许评论
                      </label>
                    </div>
                    {modalError.value ? (
                      <p role="alert" className="form-error">
                        {modalError.value}
                      </p>
                    ) : null}
                    <button
                      disabled={busy.value || chars(postForm.value.content) > postLimit.value}
                      className="button primary full"
                    >
                      {busy.value ? <CurveLoader /> : <Send size={17} />}发布动态
                    </button>
                  </form>
                ) : modal.value === 'throw' ? (
                  <form
                    className="stack-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      throwBottle()
                    }}
                  >
                    <p className="modal-intro">不写名字，也可以传递一份心意。</p>
                    <label>
                      瓶子类型
                      <select
                        value={bottleForm.value.kind}
                        onChange={(event) => {
                          bottleForm.value.kind = event.currentTarget.value as BottleKind
                        }}
                      >
                        {bottleKinds.map((kind) => (
                          <option key={kind.key} value={kind.key}>
                            {kind.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      瓶子里的话
                      <textarea
                        value={bottleForm.value.content}
                        onChange={(event) => {
                          bottleForm.value.content = event.currentTarget.value
                        }}
                        rows={7}
                        maxLength={1000}
                        placeholder="想对一个陌生同学说些什么？"
                      />
                    </label>
                    <div className="char-count">{chars(bottleForm.value.content)}/1000</div>
                    <label>
                      有效期（小时）
                      <input
                        type="number"
                        value={bottleForm.value.lifetime}
                        onChange={(event) => {
                          bottleForm.value.lifetime = Number(event.currentTarget.value)
                        }}
                        min="1"
                        max="168"
                        step="1"
                      />
                    </label>
                    <p className="inline-note">匿名投放。捞取者可以回复，瓶主不能回聊。</p>
                    {modalError.value ? (
                      <p role="alert" className="form-error">
                        {modalError.value}
                      </p>
                    ) : null}
                    <button className="button primary full">
                      投放漂流瓶 <ArrowRight size={16} />
                    </button>
                  </form>
                ) : modal.value === 'bottle' && selectedBottle.value ? (
                  <Fragment>
                    <span className="category-label">{bottleName(selectedBottle.value.kind)}</span>
                    <p className="detail-content">{selectedBottle.value.content}</p>
                    <p className="muted">{dateTime(selectedBottle.value.expires_at)} 到期</p>
                    <div className="section-heading comments-heading">
                      <h3>{selectedBottle.value.user_id === me.value?.id ? '收到的回声' : '我的回复'}</h3>
                    </div>
                    {bottleReplies.value.map((reply) => (
                      <article key={reply.id} className="bottle-reply">
                        <strong>{reply.user_id === me.value?.id ? '我的回复' : '匿名同学的回复'}</strong>
                        <p>{reply.content}</p>
                        <small>{dateTime(reply.created_at)}</small>
                      </article>
                    ))}
                    {!bottleReplies.value.length ? <p className="quiet-empty">还没有回声。</p> : null}
                    {selectedBottle.value.user_id !== me.value?.id && active(selectedBottle.value) ? (
                      <form
                        className="stack-form"
                        onSubmit={(event) => {
                          event.preventDefault()
                          replyBottle()
                        }}
                      >
                        <label>
                          匿名回复
                          <textarea
                            value={bottleReply.value}
                            onChange={(event) => {
                              bottleReply.value = event.currentTarget.value
                            }}
                            rows={3}
                            maxLength={500}
                            placeholder="给这个陌生人一份认真回应…"
                          />
                        </label>
                        <div className="char-count">{chars(bottleReply.value)}/500</div>
                        {modalError.value ? (
                          <p role="alert" className="form-error">
                            {modalError.value}
                          </p>
                        ) : null}
                        <button className="button primary full">发送回声</button>
                      </form>
                    ) : (
                      <p className="inline-note">
                        {selectedBottle.value.user_id === me.value?.id
                          ? '你可以阅读所有回复，当前不支持瓶主回聊。'
                          : '瓶子已到期，可以阅读自己的历史回复。'}
                      </p>
                    )}
                  </Fragment>
                ) : modal.value === 'capsule' ? (
                  <form
                    className="stack-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      saveCapsule()
                    }}
                  >
                    <p className="modal-intro">给未来的某一天，留一点此刻的自己。</p>
                    <label>
                      胶囊标题
                      <input
                        value={capsuleForm.value.title}
                        onChange={(event) => {
                          capsuleForm.value.title = event.currentTarget.value
                        }}
                        maxLength={80}
                        placeholder="给未来的自己"
                      />
                    </label>
                    <label>
                      想留下的话
                      <textarea
                        value={capsuleForm.value.content}
                        onChange={(event) => {
                          capsuleForm.value.content = event.currentTarget.value
                        }}
                        rows={6}
                        maxLength={2000}
                        placeholder="当你再次读到这段话时…"
                      />
                    </label>
                    <div className="char-count">{chars(capsuleForm.value.content)}/2000</div>
                    <label>
                      开启时间
                      <input
                        value={capsuleForm.value.unlock}
                        onChange={(event) => {
                          capsuleForm.value.unlock = event.currentTarget.value
                        }}
                        type="datetime-local"
                        min={capsuleMin.value}
                        required
                      />
                    </label>
                    <p className="inline-note">
                      {apiMode.value
                        ? '创建后不可修改内容与开启时间。正文在到期前不会返回给任何人，包括你自己。'
                        : '创建后不可修改内容与开启时间。演示内容保存在本机，真实私密性需由后端保证。'}
                    </p>
                    {modalError.value ? (
                      <p role="alert" className="form-error">
                        {modalError.value}
                      </p>
                    ) : null}
                    <button className="button primary full">
                      <LockKeyhole size={16} />
                      封存时间胶囊
                    </button>
                  </form>
                ) : modal.value === 'capsule-detail' && selectedCapsule.value ? (
                  <Fragment>
                    <span className="status-text">
                      {isUnlocked(selectedCapsule.value) ? '已开启' : '等待开启'}
                    </span>
                    <h3 className="capsule-detail-title">{selectedCapsule.value.title}</h3>
                    <p className="muted">{dateTime(selectedCapsule.value.unlock_at)} 开启</p>
                    {isUnlocked(selectedCapsule.value) ? (
                      <p className="detail-content">{selectedCapsule.value.content}</p>
                    ) : (
                      <div className="locked-content">
                        <LockKeyhole size={32} />
                        <p>时间还没到，让这段话再等一等。</p>
                      </div>
                    )}
                    <button
                      className="text-button danger"
                      onClick={() => {
                        removeCapsule()
                      }}
                    >
                      <Trash2 size={15} />
                      删除胶囊
                    </button>
                  </Fragment>
                ) : modal.value === 'confirm' ? (
                  <Fragment>
                    <p className="confirm-copy">{confirmText.value}</p>
                    <div className="dialog-actions">
                      <button
                        className="button secondary"
                        onClick={() => {
                          closeModal()
                        }}
                      >
                        取消
                      </button>
                      <button
                        className="button danger-fill"
                        onClick={() => {
                          runConfirm()
                        }}
                      >
                        确认操作
                      </button>
                    </div>
                  </Fragment>
                ) : modal.value === 'help' ? (
                  <Fragment>
                    <div className="help-copy">
                      <h3>一个属于校园的交流空间</h3>
                      <p>
                        这里可以分享日常、提出问题、匿名倾诉，也可以投放漂流瓶、参与每日话题、给未来写一枚时间胶囊。
                      </p>
                      <h3>先认真倾听，再友善表达</h3>
                      <p>尊重不同的经历和感受，不发布攻击、骚扰或他人的隐私信息。匿名也请保持善意。</p>
                      {apiMode.value ? (
                        <Fragment>
                          <h3>关于数据</h3>
                          <p>
                            动态、评论、漂流瓶和时间胶囊保存在校园服务器，其他同学可以看到；请不要发布真实姓名、联系方式等敏感信息。收藏、草稿和签到只留在本机浏览器。
                          </p>
                          <p>匿名内容由服务器决定展示名称，同一帖子下的匿名身份仍然稳定。</p>
                        </Fragment>
                      ) : (
                        <Fragment>
                          <h3>这是本机演示</h3>
                          <p>
                            所有内容均为虚构示例，没有连接后端。当前浏览器会保留你的演示操作；清除浏览器数据后会丢失。收藏与草稿也是本机功能。
                          </p>
                          <p>演示账号：campus、admin，无需密码。</p>
                        </Fragment>
                      )}
                      <h3>素材来源</h3>
                      <p className="credit-note">
                        主题插画都是<b>转载的同人作品，不是本项目原创</b>
                        ，版权归原作者所有，仅作个人主题样式使用。
                      </p>
                      <p className="credit-line">
                        <b>37 样式 · 顶部图带</b>
                        <br />
                        pixiv 作品 123058702 · <span>www.pixiv.net/artworks/123058702</span>
                      </p>
                      <p className="credit-line">
                        <b>37 样式 · 右栏立绘</b>
                        <br />
                        pixiv 作品 151633222 · <span>www.pixiv.net/artworks/151633222</span>
                      </p>
                      <p className="credit-line">
                        <b>夜祭样式</b>
                        <br />
                        同人图转载，非原创；来源未记录，若有异议请联系删除。
                      </p>
                      <p className="credit-line">
                        <b>恶魔样式</b>
                        <br />
                        顶部插画 pixiv 作品 145897377 · <span>www.pixiv.net/artworks/145897377</span>；背景
                        pixiv 作品 141273914 · <span>www.pixiv.net/artworks/141273914</span>
                      </p>
                      <p className="credit-line">
                        <b>168 样式</b>
                        <br />
                        顶部插画 pixiv 作品 148119999 · <span>www.pixiv.net/artworks/148119999</span>；背景
                        pixiv 作品 144375320 · <span>www.pixiv.net/artworks/144375320</span>
                      </p>
                      <p className="credit-line">
                        <b>祀样式</b>
                        <br />
                        同人图转载，非原创；来源未记录，若有异议请联系删除。
                      </p>
                      <p className="credit-line">
                        <b>奶娃广场</b>
                        <br />
                        同人图转载，非原创；来源未记录，若有异议请联系删除。
                      </p>
                    </div>
                    <button
                      className="button primary full"
                      onClick={() => {
                        closeModal()
                      }}
                    >
                      知道了
                    </button>
                  </Fragment>
                ) : modal.value === 'password' ? (
                  <form
                    className="stack-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      changePassword()
                    }}
                  >
                    <p className="inline-note">只演示界面，不存储密码或连接真实账号。</p>
                    <label>
                      旧演示密码
                      <input
                        value={oldPassword.value}
                        onChange={(event) => {
                          oldPassword.value = event.currentTarget.value
                        }}
                        type="password"
                        autoComplete="off"
                      />
                    </label>
                    <label>
                      新演示密码
                      <input
                        value={newPassword.value}
                        onChange={(event) => {
                          newPassword.value = event.currentTarget.value
                        }}
                        type="password"
                        autoComplete="off"
                        placeholder="至少 6 位"
                      />
                    </label>
                    {modalError.value ? (
                      <p role="alert" className="form-error">
                        {modalError.value}
                      </p>
                    ) : null}
                    <button className="button primary full">演示修改密码</button>
                  </form>
                ) : null}
              </div>
            </div>
          ) : null}
        </dialog>
      </div>
    </>
  )
})

export default HpwApp
