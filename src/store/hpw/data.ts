import { observable, field, subscribe } from './state'
import type { Database, Category, Reaction, BottleKind, Post, Comment, ActivityEvent } from '../../types/hpw'

export const categories: { key: Category | 'all'; name: string; description: string }[] = [
  { key: 'all', name: '全部动态', description: '校园里的每一种声音' },
  { key: 'daily', name: '校园日常', description: '记录平凡而闪光的瞬间' },
  { key: 'question', name: '提问求助', description: '你的问题，也许有人知道答案' },
  { key: 'confession', name: '匿名树洞', description: '有些心事，想说给校园听' },
  { key: 'study', name: '学习交流', description: '分享知识，一起向前' },
  { key: 'rant', name: '吐槽一下', description: '生活偶尔需要一个出口' },
  { key: 'lost_found', name: '失物招领', description: '让遗失的东西，找到回家的路' },
  { key: 'sentence', name: '一句话墙', description: '一句话，也能带来力量' },
]
export const reactions: { key: Reaction; name: string }[] = [
  { key: 'hug', name: '抱抱' },
  { key: 'understand', name: '我懂' },
  { key: 'cheer', name: '加油' },
  { key: 'same', name: '同感' },
]
export const bottleKinds: { key: BottleKind; name: string }[] = [
  { key: 'normal', name: '随便聊聊' },
  { key: 'help', name: '寻求帮助' },
  { key: 'blessing', name: '送个祝福' },
  { key: 'question', name: '一个问题' },
  { key: 'story', name: '分享故事' },
]
export const day = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
export const now = () => new Date().toISOString()
const ago = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString()
const later = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString()
export const time = field(Date.now())
export const active = (p: { expires_at: string | null }) =>
  !p.expires_at || Date.parse(p.expires_at) > time.value
export const categoryName = (key: string) => categories.find((c) => c.key === key)?.name || key
export const bottleName = (key: string) => bottleKinds.find((c) => c.key === key)?.name || key
export const dateTime = (value: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
export function relativeTime(value: string) {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000))
  return m < 1 ? '刚刚' : m < 60 ? `${m} 分钟前` : m < 1440 ? `${Math.floor(m / 60)} 小时前` : dateTime(value)
}
export const chars = (text: string) => Array.from(text.trim()).length
export function seed(): Database {
  return {
    version: 1,
    nextId: 1000,
    people: [
      {
        id: 1,
        username: 'campus',
        nickname: '路过的同学',
        enabled: true,
        name: '演示同学',
        email: '',
        phone: '',
        role: 'student',
        college: '电子与信息工程学院',
      },
      {
        id: 2,
        username: 'evening',
        nickname: '晚风收集者',
        enabled: true,
        name: '演示同学乙',
        email: '',
        phone: '',
        role: 'student',
        college: '人文学院',
      },
      {
        id: 3,
        username: 'library',
        nickname: '图书馆常驻选手',
        enabled: true,
        name: '演示同学丙',
        email: '',
        phone: '',
        role: 'student',
        college: '数理学院',
      },
      {
        id: 4,
        username: 'orange',
        nickname: '一颗橘子',
        enabled: true,
        name: '演示同学丁',
        email: '',
        phone: '',
        role: 'student',
        college: '艺术' + '学院',
      },
      {
        id: 5,
        username: 'admin',
        nickname: '校园墙管理',
        enabled: true,
        name: '演示管理员',
        email: '',
        phone: '',
        role: 'admin',
      },
    ],
    posts: [
      {
        id: 108,
        user_id: 2,
        nickname: '晚风收集者',
        category: 'daily',
        content:
          '今天傍晚从图书馆出来，刚好遇到一整片粉色的天空。\n本来被作业追着跑的一天，突然觉得也没有那么糟。\n\n如果你也还在赶路，记得抬头看看。',
        anonymous: false,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(18),
        expires_at: null,
        reactions: { '3': 'same', '4': 'hug', '5': 'cheer' },
      },
      {
        id: 107,
        user_id: 3,
        nickname: '图书馆常驻选手',
        category: 'study',
        content:
          '整理了一份期中复习的方法，分享给最近有点焦虑的同学：\n先把知识点画成一张图，再用自己的话讲一遍。讲不清楚的地方，就是需要再看看的地方。\n\n不用和别人的进度比较，今天比昨天多懂一点就很好。',
        anonymous: false,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: 205,
        created_at: ago(43),
        expires_at: null,
        reactions: { '2': 'cheer', '4': 'cheer' },
      },
      {
        id: 106,
        user_id: 4,
        nickname: '一颗橘子',
        category: 'lost_found',
        content:
          '在二食堂靠窗的位置捡到一把深蓝色折叠伞，已经交给食堂服务台了。\n丢伞的同学可以去认领，希望你今天回宿舍不用淋雨。',
        anonymous: false,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(78),
        expires_at: later(24),
        reactions: { '2': 'cheer' },
      },
      {
        id: 105,
        user_id: 2,
        nickname: '晚风收集者',
        category: 'question',
        content: '想问一下，周末图书馆的讨论室可以提前几天预约？第一次约小组讨论，有同学知道具体入口吗？',
        anonymous: true,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(105),
        expires_at: null,
        reactions: {},
      },
      {
        id: 104,
        user_id: 4,
        nickname: '一颗橘子',
        category: 'confession',
        content:
          '最近开始一个人去吃饭、散步，发现独处其实也可以很自在。\n想告诉和我有一样感受的人：慢慢来，我们都在学习怎么和自己相处。',
        anonymous: true,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(132),
        expires_at: null,
        reactions: { '2': 'understand', '3': 'hug' },
      },
      {
        id: 103,
        user_id: 1,
        nickname: '路过的同学',
        category: 'daily',
        content: '第一次在校园墙发帖，和大家打个招呼。\n愿我们都能在这里遇到一点温柔，也分享一点快乐。',
        anonymous: false,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(180),
        expires_at: null,
        reactions: { '2': 'hug' },
      },
      {
        id: 102,
        user_id: 3,
        nickname: '图书馆常驻选手',
        category: 'sentence',
        content: '不必每一天都闪闪发光，好好生活就已经很了不起。',
        anonymous: true,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(250),
        expires_at: null,
        reactions: { '2': 'same', '4': 'same' },
      },
      {
        id: 101,
        user_id: 4,
        nickname: '一颗橘子',
        category: 'rant',
        content: '早八最难的不是起床，是起床后发现外面正在下雨。\n不过热乎乎的豆浆拯救了今天！',
        anonymous: true,
        comments_enabled: true,
        resolved: false,
        pinned_comment_id: null,
        created_at: ago(360),
        expires_at: null,
        reactions: { '2': 'same' },
      },
    ],
    comments: [
      {
        id: 201,
        post_id: 108,
        user_id: 4,
        nickname: '一颗橘子',
        content: '我也看到了！是在操场边上，真的很漂亮。',
        anonymous: false,
        created_at: ago(12),
      },
      {
        id: 202,
        post_id: 108,
        user_id: 3,
        nickname: '图书馆常驻选手',
        content: '谢谢提醒，刚刚从自习室出来看了一眼。',
        anonymous: true,
        created_at: ago(8),
      },
      {
        id: 203,
        post_id: 105,
        user_id: 3,
        nickname: '图书馆常驻选手',
        content: '在学校图书馆的预约入口里可以看到开放时间。',
        anonymous: false,
        created_at: ago(60),
      },
      {
        id: 204,
        post_id: 103,
        user_id: 2,
        nickname: '晚风收集者',
        content: '欢迎！也祝你今天开心。',
        anonymous: false,
        created_at: ago(150),
      },
      {
        id: 205,
        post_id: 107,
        user_id: 2,
        nickname: '晚风收集者',
        content: '“讲不清楚的地方就是需要再看的地方”，很实用！',
        anonymous: false,
        created_at: ago(30),
      },
    ],
    bottles: [
      {
        id: 301,
        user_id: 2,
        kind: 'blessing',
        content:
          '如果这只瓶子被你捞到了，就把它当作一个小小的祝福吧。希望困扰你的事情很快有答案，希望你今天吃到了喜欢的东西。',
        created_at: ago(80),
        expires_at: later(150),
        catches: {},
      },
      {
        id: 302,
        user_id: 3,
        kind: 'question',
        content: '有没有一首歌，是你每次听都会想起大学生活的？我最近一直在单曲循环旧歌。',
        created_at: ago(200),
        expires_at: later(120),
        catches: {},
      },
      {
        id: 303,
        user_id: 4,
        kind: 'story',
        content:
          '今天帮一个迷路的新同学找到了教室。回来的路上想到，去年的我也被陌生的学姐这样帮助过。原来善意会一直传下去。',
        created_at: ago(300),
        expires_at: later(100),
        catches: {},
      },
      {
        id: 304,
        user_id: 1,
        kind: 'normal',
        content: '想听听大家最近遇到的小确幸。对我来说，是总能在食堂最后一份糖醋里脊卖完前赶到。',
        created_at: ago(400),
        expires_at: later(100),
        catches: { '2': ago(200) },
      },
    ],
    replies: [
      { id: 401, bottle_id: 304, user_id: 2, content: '是朋友给我带了一杯热奶茶。', created_at: ago(180) },
    ],
    topics: [
      { id: 501, day: day(), content: '最近，有什么小事让你觉得“今天真不错”？', created_at: ago(500) },
      {
        id: 502,
        day: day(new Date(Date.now() - 86400000)),
        content: '如果能给刚入学的自己一句建议，你会说什么？',
        created_at: ago(2000),
      },
      {
        id: 503,
        day: day(new Date(Date.now() - 172800000)),
        content: '校园里你最喜欢待着的地方是哪里？',
        created_at: ago(3500),
      },
    ],
    answers: [
      {
        id: 601,
        topic_id: 501,
        user_id: 2,
        nickname: '晚风收集者',
        content: '给妈妈打了一个不用着急挂断的电话。',
        anonymous: false,
        created_at: ago(100),
      },
      {
        id: 602,
        topic_id: 501,
        user_id: 3,
        nickname: '图书馆常驻选手',
        content: '终于弄懂了卡了两天的一道题！',
        anonymous: true,
        created_at: ago(80),
      },
      {
        id: 603,
        topic_id: 501,
        user_id: 4,
        nickname: '一颗橘子',
        content: '在校园里遇到了一只愿意靠近我的小猫。',
        anonymous: false,
        created_at: ago(40),
      },
      {
        id: 604,
        topic_id: 502,
        user_id: 2,
        nickname: '晚风收集者',
        content: '大胆尝试，不用在开始之前就要求自己擅长。',
        anonymous: true,
        created_at: ago(1800),
      },
    ],
    capsules: [
      {
        id: 701,
        user_id: 1,
        title: '给下个学期的自己',
        content: '希望你还记得这个学期想完成的那件小事，也希望你已经认识了更多喜欢的朋友。',
        unlock_at: later(720),
        created_at: ago(800),
      },
      {
        id: 702,
        user_id: 1,
        title: '今天也要好好生活',
        content:
          '写下这段话的时候，我刚刚完成了一件拖了很久的事情。想告诉现在的自己：别急，慢慢来，你已经走了很远。',
        unlock_at: ago(10),
        created_at: ago(2000),
      },
    ],
    profiles: [],
    checkins: [],
    activity: [],
    follows: [],
  }
}
export const STORAGE_KEY = 'campus-wall-demo-v1'
let initial: Database
let storageFailed = false
try {
  const saved = localStorage.getItem(STORAGE_KEY)
  const parsed = saved ? JSON.parse(saved) : null
  initial =
    parsed?.version === 1 && Array.isArray(parsed.people) && Array.isArray(parsed.posts) ? parsed : seed()
} catch {
  initial = seed()
  storageFailed = true
}
// Add only the new fields when loading an older local demonstration database.
// A retained event counts the action even if its post or reply is later deleted.
function prepareDatabase(value: Database): Database {
  if (!Array.isArray(value.follows)) value.follows = []
  if (!Array.isArray(value.checkins)) value.checkins = []
  if (!Array.isArray(value.activity) || (!value.activity.length && value.posts.length)) {
    value.activity = [
      ...value.posts.map((p) => ({
        id: `post:${p.id}`,
        user_id: p.user_id,
        kind: 'post' as const,
        created_at: p.created_at,
      })),
      ...value.comments.map((c) => ({
        id: `reply:${c.id}`,
        user_id: c.user_id,
        kind: 'reply' as const,
        created_at: c.created_at,
      })),
    ]
  }
  return value
}
export const db = observable<Database>(prepareDatabase(initial))
export const storageStatus = observable({ failed: storageFailed })
subscribe(
  db,
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
      storageStatus.failed = false
    } catch {
      storageStatus.failed = true
    }
  },
  { deep: true },
)
export const nextId = () => ++db.nextId
export const reactionsCount = (post: { reactions: Record<string, Reaction> }) =>
  Object.keys(post.reactions).length
export const resetData = () => Object.assign(db, prepareDatabase(seed()))
export function recordActivity(
  kind: ActivityEvent['kind'],
  item: { id: number; user_id: number; created_at: string },
) {
  const id = `${kind}:${item.id}`
  if (!db.activity.some((event) => event.id === id))
    db.activity.push({ id, user_id: item.user_id, kind, created_at: item.created_at })
}
export function addPost(post: Post) {
  db.posts.push(post)
  recordActivity('post', post)
}
export function addComment(comment: Comment) {
  db.comments.push(comment)
  recordActivity('reply', comment)
}
