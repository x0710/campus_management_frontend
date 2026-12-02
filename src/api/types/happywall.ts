/**
 * 校园墙（happywall，快乐墙）模块类型定义。
 *
 * 对应后端 tag「happywall」的 /api/happywall 系列接口，覆盖以下资源：
 * - 帖子：HappywallPostDto、HappywallCreatePostRequest
 * - 评论：HappywallCommentDto、HappywallCreateCommentRequest
 * - 内容附件：HappywallContentAttachment
 * - 时间胶囊：HappywallCapsuleDto、HappywallCreateCapsuleRequest
 * - 昵称档案：HappywallUserProfile、HappywallUpdateNicknameRequest
 * - 每日话题/回答：HappywallDailyTopicDto、HappywallDailyAnswerDto 及创建请求
 * - 漂流瓶/回复：HappywallBottleDto、HappywallBottleReplyDto 及创建请求
 * - 积分与成就：HappywallGrowthSummary、HappywallAchievementProgress、HappywallPointPage、HappywallGrowthRules
 * - 批量操作：HappywallBatchItem（逐项返回 index/status/data/error/id）
 *
 * 说明：字段名与后端 JSON 完全一致（snake_case）；i64 统一用 number 承接；
 * DateTime 统一用字符串（带时区的 RFC3339）；本模块未出现 Decimal 字段；
 * 枚举用字符串字面量联合类型；可空字段用 `| null`，可选字段用 `?`。
 * 供 api/happywall.ts 的请求函数与各视图复用。
 */
import type { PaginatedResponse, PageQuery } from './common'

/** 帖子分类：daily（日常）、question（提问）、confession（树洞）、study（学习）、rant（吐槽）、lost_found（失物招领）、sentence（一句话） */
export type HappywallPostCategory =
  | 'daily'
  | 'question'
  | 'confession'
  | 'study'
  | 'rant'
  | 'lost_found'
  | 'sentence'

/** 情绪回应类型：hug（抱抱）、understand（我懂）、cheer（加油）、same（同感） */
export type HappywallReactionKind = 'hug' | 'understand' | 'cheer' | 'same'

/** 漂流瓶类型：normal（普通）、help（求助）、blessing（祝福）、question（提问）、story（故事） */
export type HappywallBottleKind = 'normal' | 'help' | 'blessing' | 'question' | 'story'

/** 校园墙内容附件（api.json: ContentAttachment），下载地址为五分钟短时令牌链接 */
export interface HappywallContentAttachment {
  /** 文件 ID */
  file_id: number
  /** 原始文件名 */
  original_name: string
  /** 文件大小（字节） */
  size: number
  /** 短时下载地址，过期后重新读取附件列表即可刷新 */
  url: string
  /** 浏览器可安全内联展示的栅格图片类型 */
  inline_image: boolean
  /** 文件 MIME 类型 */
  content_type: string | null
}

/** 对外帖子详情（api.json: Post），隐藏作者账号，情绪回应只返回汇总数量 */
export interface HappywallPostDto {
  /** 帖子 ID（不是账号 ID） */
  id: number
  /** 展示昵称：匿名时展示匿名标识，非匿名时展示发布时昵称快照 */
  nickname: string
  /** 当前登录人是否为作者 */
  is_mine: boolean
  /** 当前登录人是否收藏 */
  is_favorited: boolean
  /** 帖子分类 */
  category: HappywallPostCategory
  /** 正文内容 */
  content: string
  /** 是否允许新增评论（不影响历史评论读取） */
  comments_enabled: boolean
  /** 是否已解决（仅本人有效的 question/lost_found 帖子可修改） */
  resolved: boolean
  /** 创建时间（RFC3339） */
  created_at: string
  /** 到期时间（RFC3339）；长期帖子为 null */
  expires_at: string | null
  /** 置顶评论 ID；没有置顶时为 null */
  pinned_comment_id: number | null
  /** 当前登录人的回应类型；尚未回应时为 null */
  my_reaction: HappywallReactionKind | null
  /** hug（抱抱）回应总数 */
  hugs: number
  /** understand（我懂）回应总数 */
  understands: number
  /** cheer（加油）回应总数 */
  cheers: number
  /** same（同感）回应总数 */
  sames: number
}

/** 帖子评论（api.json: Comment），置顶评论优先展示，其余按 ID 正序 */
export interface HappywallCommentDto {
  /** 评论 ID（不是帖子 ID） */
  id: number
  /** 展示昵称：匿名作者展示“匿名作者”，其他匿名用户展示本帖内稳定匿名编号 */
  nickname: string
  /** 评论正文 */
  content: string
  /** 当前登录人是否为评论作者 */
  is_mine: boolean
  /** 是否为本帖置顶评论 */
  is_pinned: boolean
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 私人时间胶囊（api.json: Capsule），仅本人可读；未到开启时间时正文为 null */
export interface HappywallCapsuleDto {
  /** 胶囊 ID */
  id: number
  /** 标题，开启前后均可见 */
  title: string
  /** 封存正文；尚未开启时为 null */
  content: string | null
  /** 开启时间（RFC3339） */
  unlock_at: string
  /** 是否已到开启时间 */
  unlocked: boolean
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 每日话题详情（api.json: DailyTopic），不嵌入回答列表 */
export interface HappywallDailyTopicDto {
  /** 话题 ID */
  id: number
  /** 中国标准时间自然日，格式 YYYY-MM-DD */
  day: string
  /** 话题正文 */
  content: string
  /** 创建时间（RFC3339） */
  created_at: string
  /** 该话题下未删除的回答总数 */
  answer_count: number
  /** 当前登录人是否已有一条未删除回答 */
  has_answered: boolean
}

/** 话题回答（api.json: DailyAnswer） */
export interface HappywallDailyAnswerDto {
  /** 回答 ID（不是话题 ID） */
  id: number
  /** 展示昵称：匿名为“匿名同学”，非匿名展示发布时昵称 */
  nickname: string
  /** 当前登录人是否为回答作者 */
  is_mine: boolean
  /** 回答正文 */
  content: string
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 匿名漂流瓶（api.json: Bottle），不含投放者账号、姓名或昵称 */
export interface HappywallBottleDto {
  /** 漂流瓶 ID */
  id: number
  /** 瓶子类型 */
  kind: HappywallBottleKind
  /** 正文内容 */
  content: string
  /** 当前登录人是否为投放者 */
  is_mine: boolean
  /** 到期时间（RFC3339），过期后不能捞取或回复 */
  expires_at: string
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 漂流瓶回复（api.json: BottleReply），不返回回复者账号、姓名或昵称 */
export interface HappywallBottleReplyDto {
  /** 回复 ID */
  id: number
  /** 回复正文 */
  content: string
  /** 当前登录人是否为发送者 */
  is_mine: boolean
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 本人校园墙昵称档案（api.json: UserProfile），不含账号真实姓名或账号 ID */
export interface HappywallUserProfile {
  /** 本人校园墙昵称；尚未设置时为 null */
  nickname: string | null
}

/** 本人成长概览（api.json: GrowthSummary） */
export interface HappywallGrowthSummary {
  /** 累计积分 */
  total_points: number
  /** 中国标准时间今天所得积分（含成就奖励） */
  today_points: number
  /** 当前等级 */
  level: number
  /** 当前等级名称 */
  level_name: string
  /** 升级还需积分；满级时为 null */
  points_to_next_level: number | null
  /** 已解锁成就数量 */
  unlocked_achievements: number
  /** 今天是否已签到 */
  checked_in_today: boolean
}

/** 成就规则（api.json: AchievementRule） */
export interface HappywallAchievementRule {
  /** 成就代码 */
  code: string
  /** 成就名称 */
  name: string
  /** 计分行为事件 */
  event: string
  /** 达成所需次数 */
  target: number
  /** 解锁奖励积分 */
  bonus_points: number
}

/** 本人成就进度（api.json: AchievementProgress = AchievementRule + progress/unlocked_at） */
export interface HappywallAchievementProgress extends HappywallAchievementRule {
  /** 已计分的行为次数，上限为 target */
  progress: number
  /** 解锁时间（RFC3339）；未解锁时为 null */
  unlocked_at: string | null
}

/** 签到结果（api.json: CheckInResult） */
export interface HappywallCheckInResult {
  /** 当天首次签到为 true，重复签到为 false */
  awarded: boolean
  /** 本次签到新增积分（含本次解锁的成就奖励） */
  points_awarded: number
  /** 签到后的本人成长概览 */
  summary: HappywallGrowthSummary
}

/** 积分流水（api.json: PointEntry） */
export interface HappywallPointEntry {
  /** 流水 ID */
  id: number
  /** 计分行为事件 */
  event: string
  /** 幂等键：业务资源ID、话题日期、签到日期或成就代码 */
  resource_key: string
  /** 本次积分 */
  points: number
  /** 结算日期（中国标准时间） */
  day: string
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 积分流水分页（api.json: PointPage），使用独立契约避免与其他资源分页混淆 */
export type HappywallPointPage = PaginatedResponse<HappywallPointEntry>

/** 等级规则（api.json: LevelRule） */
export interface HappywallLevelRule {
  /** 等级 */
  level: number
  /** 等级名称 */
  name: string
  /** 达到该等级所需最低积分 */
  minimum_points: number
}

/** 积分规则（api.json: RewardRule） */
export interface HappywallRewardRule {
  /** 计分行为事件 */
  event: string
  /** 事件名称 */
  name: string
  /** 单次积分 */
  points: number
  /** 每日上限 */
  daily_limit: number
  /** 唯一性约束说明 */
  uniqueness: string
}

/** 服务端计分规则（api.json: GrowthRules） */
export interface HappywallGrowthRules {
  /** 积分规则列表 */
  rewards: HappywallRewardRule[]
  /** 成就规则列表 */
  achievements: HappywallAchievementRule[]
  /** 等级规则列表 */
  levels: HappywallLevelRule[]
}

/**
 * 批量操作逐项结果（api.json: BatchItem_*）。
 * 按输入顺序返回，每项独立提交，失败不回滚其他项；
 * index 为输入项下标，status 为对应单条操作的 HTTP 状态码，data 为成功结果，error 为失败原因。
 */
export interface HappywallBatchItem<T = unknown> {
  /** 输入项从 0 开始的下标 */
  index: number
  /** 对应单条操作的 HTTP 状态码 */
  status: number
  /** 成功结果；批量创建顶层资源时为新记录 ID */
  data?: T
  /** 失败原因，成功时为 null */
  error?: string | null
  /** 目标资源 ID；批量创建顶层资源时为 null */
  id?: number | null
}

/** 帖子分页查询参数（GET /api/happywall/posts） */
export interface HappywallPostQuery extends PageQuery {
  /** 帖子分类精确过滤；未知分类返回空列表 */
  category?: HappywallPostCategory
  /** true 仅查看本人发布的帖子，默认 false */
  mine?: boolean
  /** 正文关键词，去除首尾空白后 1 至 100 字，字面子串匹配（区分大小写） */
  keyword?: string
  /** true 只看已解决；false 只看未解决；省略不筛选 */
  resolved?: boolean
  /** true 只看本人收藏的有效帖子，默认 false */
  favorites_only?: boolean
}

/** 发布帖子请求（POST /api/happywall/posts） */
export interface HappywallCreatePostRequest {
  /** 帖子分类（必填） */
  category: HappywallPostCategory
  /** 正文（必填，1 至 2000 字；sentence 最多 100 字） */
  content: string
  /** 已由本人上传的文件 ID，按输入顺序展示，最多 9 个 */
  attachment_ids?: number[]
  /** 发布时昵称（未设置本人档案时必填，1 至 24 字） */
  nickname?: string
  /** 是否匿名发布，默认 true */
  anonymous?: boolean
  /** 是否允许新增评论，默认 true */
  comments_enabled?: boolean
  /** 有效期，仅接受 0（长期）、24 或 168 小时，默认 0 */
  lifetime_hours?: number
}

/** 发表评论请求（POST /api/happywall/posts/{id}/comments） */
export interface HappywallCreateCommentRequest {
  /** 评论正文（必填，1 至 500 字，不能全为空白） */
  content: string
  /** 已由本人上传的文件 ID，按输入顺序展示，最多 3 个 */
  attachment_ids?: number[]
  /** 发布时昵称（未设置本人档案时必填，1 至 24 字） */
  nickname?: string
  /** 是否匿名发布，默认 true */
  anonymous?: boolean
}

/** 开启/关闭帖子评论请求（PUT /api/happywall/posts/{id}/comments-enabled） */
export interface HappywallCommentsEnabledRequest {
  /** 是否允许新增评论 */
  enabled: boolean
}

/** 设置/取消本人收藏请求（PUT /api/happywall/posts/{id}/favorite） */
export interface HappywallFavoriteRequest {
  /** 是否收藏 */
  favorited: boolean
}

/** 设置/取消置顶评论请求（PUT /api/happywall/posts/{id}/pinned-comment） */
export interface HappywallPinCommentRequest {
  /** 该帖内未删除的评论 ID；传 null 或省略取消置顶 */
  comment_id?: number | null
}

/** 设置/清除情绪回应请求（PUT /api/happywall/posts/{id}/reaction） */
export interface HappywallReactionRequest {
  /** 回应类型；null 或省略取消本人回应 */
  kind?: HappywallReactionKind | null
}

/** 设置已解决状态请求（PATCH /api/happywall/posts/{id}/resolved） */
export interface HappywallResolveRequest {
  /** 是否已解决 */
  resolved: boolean
}

/** 创建时间胶囊请求（POST /api/happywall/capsules） */
export interface HappywallCreateCapsuleRequest {
  /** 标题（必填，1 至 80 字，不能全为空白） */
  title: string
  /** 封存正文（必填，1 至 2000 字，不能全为空白） */
  content: string
  /** 未来的带时区 RFC3339 时间，最多距现在 1825 天 */
  unlock_at: string
}

/** 设置本人校园墙昵称请求（PUT /api/happywall/profile/nickname） */
export interface HappywallUpdateNicknameRequest {
  /** 去除首尾空白后 1 至 24 个字，不能清空；昵称无需全站唯一 */
  nickname: string
}

/** 安排每日话题请求（POST /api/happywall/daily-topics） */
export interface HappywallCreateDailyTopicRequest {
  /** 话题日期，有效 YYYY-MM-DD（中国标准时间自然日） */
  day: string
  /** 话题正文（必填，1 至 200 字，不能全为空白） */
  content: string
}

/** 回答今天话题请求（POST /api/happywall/daily-topics/{id}/answers） */
export interface HappywallCreateDailyAnswerRequest {
  /** 回答正文（必填，1 至 100 字，不能全为空白） */
  content: string
  /** 已由本人上传的文件 ID，按输入顺序展示，最多 3 个 */
  attachment_ids?: number[]
  /** 发布时昵称（未设置本人档案时必填，1 至 24 字） */
  nickname?: string
  /** 是否匿名发布，默认 true */
  anonymous?: boolean
}

/** 投放漂流瓶请求（POST /api/happywall/bottles） */
export interface HappywallCreateBottleRequest {
  /** 瓶子类型（必填） */
  kind: HappywallBottleKind
  /** 正文（必填，1 至 1000 字，不能全为空白） */
  content: string
  /** 有效期，1 至 2880 小时的整数，默认 2880 */
  lifetime_hours?: number
}

/** 回复漂流瓶请求（POST /api/happywall/bottles/{id}/replies） */
export interface HappywallBottleReplyRequest {
  /** 回复正文（必填，1 至 500 字，不能全为空白） */
  content: string
}
