/**
 * 学生端主页配置。
 *
 * 主页是学生端菜单的第一项：上方「常用功能」由学生自行从左侧菜单中选择（最多 4 个），
 * 下方依次展示「每日话题」与「校园论坛」的摘要，点击后进入独立页面查看完整内容。
 * 本文件集中维护主页相关的模块 key、路由片段、分页与分类展示常量，
 * 供页面、路由与状态存储复用，避免散落魔法字符串。
 */
import type {
  HappywallPostCategory,
  HappywallReactionKind,
} from '../api/types/happywall'

/** 学生端主页模块 key（与 i18n 的 portal.student_home 对应，固定为菜单第一项） */
export const STUDENT_HOME_MODULE_KEY = 'student_home'

/** 常用功能最多展示数量 */
export const STUDENT_QUICK_MODULE_LIMIT = 4

/**
 * 常用功能默认选择：课表、请假、成绩、公告。
 * 当学生尚未自定义或历史选择全部失效时使用，保证主页首屏不出现空白。
 */
export const STUDENT_QUICK_MODULE_DEFAULTS = [
  'student_m1',
  'student_m2',
  'student_m3',
  'student_m4',
] as const

/** 每日话题独立页面路由片段（拼接在门户路径之后） */
export const STUDENT_DAILY_TOPIC_ROUTE = 'daily-topic'

/** 校园论坛独立页面路由片段 */
export const STUDENT_FORUM_ROUTE = 'forum'

/** 校园论坛「发布帖子」独立页面片段（拼接在 forum 之后，必须先于帖子详情路由匹配） */
export const STUDENT_FORUM_CREATE_ROUTE = 'new'

/** 主页论坛区最多预览的帖子数量 */
export const STUDENT_HOME_FORUM_PREVIEW_LIMIT = 3

/** 每日话题回答分页大小 */
export const STUDENT_DAILY_ANSWER_PAGE_SIZE = 10

/** 校园论坛帖子分页大小 */
export const STUDENT_FORUM_PAGE_SIZE = 10

/** 校园论坛帖子详情评论分页大小 */
export const STUDENT_FORUM_COMMENT_PAGE_SIZE = 20

/**
 * 校园墙帖子分类：顺序即论坛筛选标签顺序。
 * 分类文案对应 i18n 的 studentHome.category_${category}。
 */
export const HAPPYWALL_POST_CATEGORIES: HappywallPostCategory[] = [
  'daily',
  'question',
  'study',
  'confession',
  'rant',
  'lost_found',
  'sentence',
]

/** 情绪回应类型顺序：与帖子详情页的回应按钮顺序一致 */
export const HAPPYWALL_REACTIONS: HappywallReactionKind[] = [
  'hug',
  'understand',
  'cheer',
  'same',
]

/** 学生端校园墙写操作所需权限码（代码要求 34：按权限决定按钮是否展示） */
export const HAPPYWALL_PERMISSIONS = {
  createPost: 'happywall.post.create',
  createComment: 'happywall.comment.create',
  setReaction: 'happywall.reaction.set',
  createDailyAnswer: 'happywall.daily_answer.create',
  /** 修改本人回答（后端无更新接口，采用删除旧回答 + 重新发布的组合操作） */
  deleteDailyAnswer: 'happywall.daily_answer.delete',
  /** 删除本人帖子 */
  deletePost: 'happywall.post.delete',
  /** 管理删除他人帖子（与 deletePost 同时具备时可删除任意帖子） */
  moderatePost: 'happywall.post.moderate',
  /** 删除本人评论 */
  deleteComment: 'happywall.comment.delete',
  /** 管理删除他人评论（与 deleteComment 同时具备时可删除任意评论） */
  moderateComment: 'happywall.comment.moderate',
  /** 修改本人校园墙昵称 */
  updateNickname: 'happywall.profile.update',
} as const

/** 各帖子分类的 antd Tag 颜色 */
export const HAPPYWALL_CATEGORY_COLORS: Record<HappywallPostCategory, string> = {
  daily: 'blue',
  question: 'purple',
  study: 'geekblue',
  confession: 'magenta',
  rant: 'orange',
  lost_found: 'cyan',
  sentence: 'green',
}
