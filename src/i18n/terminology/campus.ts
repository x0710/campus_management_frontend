/**
 * 校园项目的专用展示用语。
 *
 * 校园的审批指标覆盖请假 / 公告 / 课程 / 报销等多种业务，字段含义是审批说明而非评分规则，
 * 因此显示为「审批详情」；党建侧保持「加分细则」（见 party.ts）。
 * 两个项目的措辞分别维护，避免改动一处影响另一处（代码要求 33）。
 */
export const CAMPUS_TERMINOLOGY_OVERRIDES: Record<string, readonly [string, string]> = {
  'approvalTemplate.fieldDescription': ['审批详情', 'Approval Details'],
  'approvalTemplate.fieldDescriptionPlaceholder': ['请填写审批详情，不填则留空', 'Enter approval details, or leave empty'],
  // 审批指南为两端共用面板，公共文案是党建口径（指标 / 加分细则）；校园侧按审批模板措辞展示
  'partyProfile.guideEmpty': ['暂无已启用的审批模板', 'No enabled approval templates'],
  'partyProfile.guideStepsEmpty': ['该模板暂未配置审批步骤', 'No approval steps configured for this template'],
  'partyProfile.guideRulesTitle': ['审批说明', 'Approval Details'],
  'partyProfile.guideRulesNone': ['该模板暂未配置审批说明', 'No approval details configured for this template'],
}
