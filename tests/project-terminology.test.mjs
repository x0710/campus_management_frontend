import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PROJECT_TERMINOLOGY, projectTerminology, terminologyOf } from '../src/i18n/terminology/index.ts'
import messages from '../src/i18n/messages.ts'

test('党建与校园的审批指标描述分别维护，互不影响', () => {
  const key = 'approvalTemplate.fieldDescription'
  assert.deepEqual([...PROJECT_TERMINOLOGY.party[key]], ['加分细则', 'Scoring Rules'])
  assert.deepEqual([...PROJECT_TERMINOLOGY.campus[key]], ['审批详情', 'Approval Details'])
  // 公共文案保持党建原有表述：直接读取字典的代码路径也不会变成校园用语
  assert.equal(messages.zh.approvalTemplate.fieldDescription, '加分细则')
  assert.equal(messages.en.approvalTemplate.fieldDescription, 'Scoring Rules')
  assert.equal(messages.zh.approvalTemplate.fieldDescriptionPlaceholder, '请填写加分细则，不填则留空')
})

test('两个项目覆盖的文案键保持一致，避免某一侧漏配', () => {
  assert.deepEqual(
    Object.keys(PROJECT_TERMINOLOGY.party).sort(),
    Object.keys(PROJECT_TERMINOLOGY.campus).sort(),
  )
})

test('按指定项目应用用语覆盖，两个项目各取各的文案', () => {
  const key = 'approvalTemplate.fieldDescription'
  assert.equal(terminologyOf('party', key, '公共文案', 'zh'), '加分细则')
  assert.equal(terminologyOf('party', key, '公共文案', 'en'), 'Scoring Rules')
  assert.equal(terminologyOf('campus', key, '公共文案', 'zh'), '审批详情')
  assert.equal(terminologyOf('campus', key, '公共文案', 'en'), 'Approval Details')
  assert.equal(
    terminologyOf('campus', 'approvalTemplate.fieldDescriptionPlaceholder', '公共文案', 'zh'),
    '请填写审批详情，不填则留空',
  )
  // 未配置覆盖的键原样返回
  assert.equal(terminologyOf('campus', 'common.save', '保存', 'zh'), '保存')
})

test('按当前项目应用用语覆盖（测试环境未指定 VITE_PROJECT，回退党建项目）', () => {
  assert.equal(projectTerminology('approvalTemplate.fieldDescription', '公共文案', 'zh'), '加分细则')
  assert.equal(projectTerminology('approvalTemplate.fieldDescription', '公共文案', 'en'), 'Scoring Rules')
  assert.equal(
    projectTerminology('approvalTemplate.fieldDescriptionPlaceholder', '公共文案', 'en'),
    'Enter the scoring rules, or leave empty',
  )
  // 未配置覆盖的键原样返回
  assert.equal(projectTerminology('common.save', '保存', 'zh'), '保存')
})
