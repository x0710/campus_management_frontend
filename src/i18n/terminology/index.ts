/**
 * 项目级展示用语入口：同一套代码、两个项目对外措辞不同时集中在这里覆盖。
 *
 * 两个项目的具体用语分别维护在 party.ts / campus.ts（代码要求 33：不能共用一个配置文件），
 * 本文件只负责按构建期的 VITE_PROJECT 选择对应覆盖表。
 * 未列出的文案继续使用 messages.ts 中的公共文案。
 */

import { PROJECT_KEY, type ProjectKey } from '../../projects'
import { CAMPUS_TERMINOLOGY_OVERRIDES } from './campus'
import { PARTY_TERMINOLOGY_OVERRIDES } from './party'

/** 一个项目的中英文用语覆盖表；每条必须是 [中文, 英文]，避免漏翻 */
export type TerminologyOverrides = Record<string, readonly [string, string]>

/** 全部项目的用语覆盖表 */
export const PROJECT_TERMINOLOGY: Record<ProjectKey, TerminologyOverrides> = {
  party: PARTY_TERMINOLOGY_OVERRIDES,
  campus: CAMPUS_TERMINOLOGY_OVERRIDES,
}

/**
 * 按指定项目覆盖单条文案（纯函数，便于测试与复用）。
 * @param project 类型：ProjectKey；默认值：无；是否必填：必填；要取用语的项目
 * @param key 类型：string；默认值：无；是否必填：必填；文案键（如 approvalTemplate.fieldDescription）
 * @param text 类型：string；默认值：无；是否必填：必填；公共文案，未配置覆盖时原样返回
 * @param locale 类型：'zh' | 'en'；默认值：无；是否必填：必填；决定取中文还是英文
 * @returns 类型：string；该项目下实际展示的文案
 */
export function terminologyOf(project: ProjectKey, key: string, text: string, locale: 'zh' | 'en'): string {
  const override = PROJECT_TERMINOLOGY[project][key]
  if (!override) return text
  return override[locale === 'zh' ? 0 : 1]
}

/**
 * 按当前项目覆盖单条文案。
 * @param key 类型：string；默认值：无；是否必填：必填；文案键（如 approvalTemplate.fieldDescription）
 * @param text 类型：string；默认值：无；是否必填：必填；公共文案，未配置覆盖时原样返回
 * @param locale 类型：'zh' | 'en'；默认值：无；是否必填：必填；决定取中文还是英文
 * @returns 类型：string；当前项目下实际展示的文案
 */
export function projectTerminology(key: string, text: string, locale: 'zh' | 'en'): string {
  return terminologyOf(PROJECT_KEY, key, text, locale)
}
