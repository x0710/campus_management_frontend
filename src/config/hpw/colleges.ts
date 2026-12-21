// 学院列表：按学校 15 个院系（含医学部）的顺序，个人资料里用下拉选择。
// 加新院系只改这里，设置页的下拉和帖子上的学院标签会一起生效。
export const COLLEGES = [
  '人文学院',
  '政法学院',
  '外国语学院',
  '商学院',
  '教育学院',
  '马克思主义学院',
  '体育学院',
  '艺术学院',
  '数理学院',
  '化学化工学院',
  '生命科学学院',
  '电子与信息工程学院',
  '机电工程学院',
  '建筑工程学院',
  '医学部',
] as const

export type College = (typeof COLLEGES)[number]

/** 学院简称：帖子上空间有限，标签里用短名（医学部本来就短） */
const SHORT: Record<string, string> = {
  人文学院: '人文',
  政法学院: '政法',
  外国语学院: '外语',
  商学院: '商学',
  教育学院: '教育',
  马克思主义学院: '马院',
  体育学院: '体育',
  艺术学院: '艺术',
  数理学院: '数理',
  化学化工学院: '化化',
  生命科学学院: '生科',
  电子与信息工程学院: '电信',
  机电工程学院: '机电',
  建筑工程学院: '建工',
  医学部: '医学部',
}

export function collegeShort(name: string): string {
  return SHORT[name] || name.replace(/学院$/, '')
}
/** 院徽标志图：从校徽图里裁出每枚院徽的主体图形（96×96 透明底），
 *  小尺寸下比整枚印章清晰得多——整枚印章在 14px 会糊成一个圆点。 */
export const COLLEGE_ART: Record<string, string> = {
  人文学院: `${import.meta.env.BASE_URL}themes/college/mark/humanities.avif`,
  政法学院: `${import.meta.env.BASE_URL}themes/college/mark/politics-law.avif`,
  外国语学院: `${import.meta.env.BASE_URL}themes/college/mark/foreign-languages.avif`,
  商学院: `${import.meta.env.BASE_URL}themes/college/mark/business.avif`,
  教育学院: `${import.meta.env.BASE_URL}themes/college/mark/education.avif`,
  马克思主义学院: `${import.meta.env.BASE_URL}themes/college/mark/marxism.avif`,
  体育学院: `${import.meta.env.BASE_URL}themes/college/mark/sports.avif`,
  艺术学院: `${import.meta.env.BASE_URL}themes/college/mark/arts.avif`,
  数理学院: `${import.meta.env.BASE_URL}themes/college/mark/math-physics.avif`,
  化学化工学院: `${import.meta.env.BASE_URL}themes/college/mark/chemistry.avif`,
  生命科学学院: `${import.meta.env.BASE_URL}themes/college/mark/life-sciences.avif`,
  电子与信息工程学院: `${import.meta.env.BASE_URL}themes/college/mark/electronics.avif`,
  机电工程学院: `${import.meta.env.BASE_URL}themes/college/mark/mechatronics.avif`,
  建筑工程学院: `${import.meta.env.BASE_URL}themes/college/mark/civil.avif`,
  医学部: `${import.meta.env.BASE_URL}themes/college/mark/medicine.avif`,
}

export function collegeArt(name: string): string {
  return COLLEGE_ART[name] || ''
}
