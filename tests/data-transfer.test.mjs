import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, exportSheet, inScope, language, submitRows, template } from '../src/utils/transfer/workbook.ts'
import { allPages, arrayPages, withDetails } from '../src/utils/transfer/exportRows.ts'
import { calendar, courses, rewards, offerings } from '../src/utils/transfer/academic.ts'
import { roles, permissions, organizations } from '../src/utils/transfer/administration.ts'
import { attendanceTransfer } from '../src/utils/transfer/attendance.ts'
import { schedules } from '../src/utils/transfer/personal.ts'
import { approvalTemplates } from '../src/utils/transfer/approvalTemplates.ts'
import { timestamp } from '../src/utils/transfer/fields.ts'
import { buildXlsxBytes } from '../src/utils/xlsx.ts'

const tr = language('zh')
const current = () => true
function sheet(spec, data, locale = 'zh') {
  const [first] = template(spec, language(locale), data)
  return [first.columns.map(c => c.header), ...first.rows]
}
function check(spec, ...data) {
  return analyze(spec, sheet(spec, data), tr)
}
const math = ['M01', '数学', 'compulsory', 2, 60]

test('两种语言的样表均从第 5 行开始，校验按实际 Excel 行号定位', () => {
  const rows = analyze(courses, sheet(courses, [math, [], ['M01', '其他', 'general', 2], ['', '', 'x', -1]], 'en'), tr)
  assert.equal(rows[0].values.credit, '2')
  assert.equal(rows[1].line, 7)
  assert.match(rows[1].issues[0], /第 5 行重复/)
  assert.equal(rows[2].issues.length, 3)
  assert.equal(template(courses, tr)[0].dataValidations[0].sqref, 'C5:C1048576')
  assert.equal(buildXlsxBytes(template(courses, tr))[0], 0x50)
})
test('拒绝空表、同表头的其他模块、说明行被覆盖、额外列与超长数字编号', () => {
  assert.throws(() => check(courses), /没有数据/)
  assert.throws(() => analyze(roles, sheet(permissions, [['a', 'b']]), tr), /不匹配/)
  const data = sheet(courses, [math])
  data[1] = math
  assert.throws(() => analyze(courses, data, tr), /不匹配/)
  assert.equal(check(courses, [...math, 'extra'])[0].issues.length, 1)
  assert.match(check(rewards, [1234567890123456, 'A', '0.1'])[0].issues[0], /文本/)
})
test('奖助金额精确往返到分，导出只含指定列并保留文本编号', () => {
  const [ok, bad] = check(rewards, [12, '助学金', '10.01'], [13, '其他', '0.001'])
  assert.equal(ok.values.amount_cents, 1001)
  assert.equal(bad.issues.length, 1)
  const exported = exportSheet('奖助', rewards.fields, [{ ...ok.values, token: 'secret' }], tr)
  assert.deepEqual(exported.rows, [['12', '助学金', '10.01']])
})
test('日期、教学周和时间段在提交之前校验', () => {
  assert.throws(() => timestamp(['日期', 'Date']).parse('2026-02-29 12:00', tr))
  assert.equal(check(calendar, ['假期', 'holiday', '2026-05-03', '2026-05-01'])[0].issues.length, 1)
  const lesson = ['春季', '数学', '2026-03-02', 'all', 1, 1, 12, 480, 525, '101']
  assert.deepEqual(check(schedules, lesson)[0].issues, [])
  assert.equal(check(schedules, [...lesson.slice(0, 8), 460, '101'])[0].issues.length, 1)
  assert.equal(check(offerings, [1, 2, '春', 30, '2026-01-03 09:00', '2026-01-02 09:00', ...lesson.slice(4)])[0].issues.length, 1)
})
test('组织范围和门户类型错误时阻止整表提交', async () => {
  const spec = inScope(organizations, 'parent_id', new Set([12]))
  const rows = check(spec, ['A', '一', 12], ['B', '二', 13], ['C', '三'])
  assert.deepEqual(rows.map(row => row.issues.length), [0, 1, 1])
  let calls = 0
  await assert.rejects(submitRows({ ...spec, submit: async () => calls++ }, rows, current, () => {}))
  assert.equal(calls, 0)
  assert.equal(check(approvalTemplates(false), [12, '模板', 'party'])[0].issues.length, 1)
})
test('失败立即中止，未确认行可以生成续传样表，账号切换中止后续请求', async () => {
  const rows = check(roles, ['x', '一'], ['y', '二'], ['z', '三'])
  const saved = []
  let count = 0
  const spec = { ...roles, submit: async row => {
    if (row.code === 'y') throw new Error('failed')
    saved.push(row.code)
  } }
  await assert.rejects(submitRows(spec, rows, current, n => { count = n }), /failed/)
  assert.deepEqual(saved, ['x'])
  assert.equal(count, 1)
  assert.deepEqual(check(roles, ...rows.slice(count).map(r => r.cells)).map(r => r.values.code), ['y', 'z'])
  await submitRows(spec, rows, () => saved.length === 1, () => assert.fail())
  assert.deepEqual(saved, ['x', 'x'])
})
test('考勤使用服务端批量上限，按成功批次累计进度', async () => {
  const { spec } = attendanceTransfer(12, 2)
  const rows = check(spec, ...Array.from({ length: 201 }, (_, i) => [i + 1, 'present']))
  const sent = [], progress = []
  await submitRows({ ...spec, batch: { ...spec.batch, save: async batch => sent.push(batch.length) } }, rows, current, n => progress.push(n))
  assert.deepEqual(sent, [200, 1])
  assert.deepEqual(progress, [200, 201])
})
test('跨页导出保留查询条件和顺序，取消或超过上限不返回截断结果', async () => {
  const load = allPages(async ({ page, page_size }) => {
    assert.equal(page_size, 100)
    return { data: [{ page }], total: 101 }
  })
  assert.deepEqual(await withDetails(load, async r => ({ n: r.page * 2 }))(current), [{ page: 1, n: 2 }, { page: 2, n: 4 }])
  await assert.rejects(load(() => false))
  await assert.rejects(allPages(async () => ({ data: [], total: 10001 }))(current))
  const raw = arrayPages(2, async ({ page }) => page === 1 ? [1, 2] : [3], async items => items.filter(x => x > 2))
  assert.deepEqual(await raw(current), [3])
})
