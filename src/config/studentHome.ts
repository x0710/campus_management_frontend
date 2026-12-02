/**
 * 学生端主页配置。
 *
 * 主页是学生端菜单的第一项：上方「常用功能」由学生自行从左侧菜单中选择（最多 4 个），
 * 下方依次展示「每日话题」与「校园论坛」的摘要，点击后进入独立页面查看完整内容。
 * 本文件集中维护主页相关的模块 key、路由片段、分页与分类展示常量，
 * 供页面、路由与状态存储复用，避免散落魔法字符串。
 */
import type { HappywallPostCategory } from '../api/types/happywall'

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
