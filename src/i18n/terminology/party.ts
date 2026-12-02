/**
 * 党建项目的专用展示用语。
 *
 * 与校园项目共用一个「审批指标」表单，但党建侧的这个字段本质是评分规则，
 * 因此固定为「加分细则」；校园侧同类页面使用「审批详情」（见 campus.ts）。
 * 两个项目的措辞分别维护，避免改动一处影响另一处（代码要求 33）。
 */
export const PARTY_TERMINOLOGY_OVERRIDES: Record<string, readonly [string, string]> = {
  'approvalTemplate.fieldDescription': ['加分细则', 'Scoring Rules'],
  'approvalTemplate.fieldDescriptionPlaceholder': ['请填写加分细则，不填则留空', 'Enter the scoring rules, or leave empty'],
}
