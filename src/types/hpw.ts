import type {
  HappywallPostCategory,
  HappywallReactionKind,
  HappywallBottleKind,
} from '../api/types/happywall'

export type Category = HappywallPostCategory
export type Reaction = HappywallReactionKind
export type BottleKind = HappywallBottleKind
export type View = 'wall' | 'topics' | 'bottles' | 'capsules' | 'mine' | 'settings' | 'profile'
export interface Person {
  id: number
  username: string
  nickname: string
  enabled: boolean
  name: string
  email: string
  phone: string
  role: 'student' | 'admin'
  avatar?: string
  college?: string
  major?: string
  entry_year?: number | null
  bio?: string
}
export interface Follow {
  follower_id: number
  following_id: number
  created_at: string
}
export interface Post {
  id: number
  user_id: number
  nickname: string
  category: Category
  content: string
  anonymous: boolean
  comments_enabled: boolean
  resolved: boolean
  pinned_comment_id: number | null
  created_at: string
  expires_at: string | null
  reactions: Record<string, Reaction>
}
export interface Comment {
  id: number
  post_id: number
  user_id: number
  nickname: string
  content: string
  anonymous: boolean
  created_at: string
}
export interface Bottle {
  id: number
  user_id: number
  kind: BottleKind
  content: string
  created_at: string
  expires_at: string
  catches: Record<string, string>
}
export interface BottleReply {
  id: number
  bottle_id: number
  user_id: number
  content: string
  created_at: string
}
export interface Topic {
  id: number
  day: string
  content: string
  created_at: string
  answer_count?: number
}
export interface Answer {
  id: number
  topic_id: number
  user_id: number
  nickname: string
  content: string
  anonymous: boolean
  created_at: string
}
export interface Capsule {
  id: number
  user_id: number
  title: string
  content: string
  unlock_at: string
  created_at: string
}
export interface Profile {
  id: number
  user_id: number
  id_card: string
  native_place: string
  household_location: string
  household_type: string
  ethnic: string
  father_name: string
  father_phone: string
  father_company: string
  mother_name: string
  mother_phone: string
  mother_company: string
}
export interface DailyQuote {
  text: string
  source: string
  author: string
  provider: 'hitokoto' | 'local'
  uuid?: string
}
export interface CheckIn {
  user_id: number
  day: string
  created_at: string
  quote: DailyQuote
}
export interface ActivityEvent {
  id: string
  user_id: number
  kind: 'post' | 'reply'
  created_at: string
}
export interface Database {
  version: 1
  nextId: number
  people: Person[]
  posts: Post[]
  comments: Comment[]
  bottles: Bottle[]
  replies: BottleReply[]
  topics: Topic[]
  answers: Answer[]
  capsules: Capsule[]
  profiles: Profile[]
  checkins: CheckIn[]
  activity: ActivityEvent[]
  follows: Follow[]
}
