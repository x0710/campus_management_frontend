import assert from 'node:assert/strict'
import test from 'node:test'
import { BULK_LOOKUP_SHEET_NAMES, BULK_TEMPLATE_COLUMNS } from '../src/config/bulkMembers.ts'
import { buildMemberTemplateSheets } from '../src/utils/bulkMemberTemplate.ts'
import { analyzeMemberRows } from '../src/utils/bulkMemberCheck.ts'

import messages from '../src/i18n/messages.ts'
import { toImportItem } from '../src/utils/bulkMemberImport/unifiedPayload.ts'

test('新版样本为二十二列，组织/身份/角色拆列并带下拉选项', () => {
  const orgs = [{ id: 10, code: 'BRANCH', name: '支部', parent_id: null }]
  const positions = [{ code: 'member', name: '党员', organization_id: 10, usage_scope: 'self_only' }]
  const roles = [{ id: 15, name: '党组织成员', code: 'PARTY_MEMBER' }]
  const { sheets } = buildMemberTemplateSheets({
    t: (key) => key.split('.').reduce((value, part) => value[part], messages.zh),
    orgs, positions, roles, orgNameById: new Map([[10, '支部']]),
  })
  assert.equal(BULK_TEMPLATE_COLUMNS.length, 22)
  assert.deepEqual(BULK_TEMPLATE_COLUMNS.slice(0, 5).map((col) => col.key), ['uid', 'username', 'name', 'org1', 'identity1'])
  assert.equal(BULK_TEMPLATE_COLUMNS.at(-1).key, 'gender')
  assert.ok(!BULK_TEMPLATE_COLUMNS.some((col) => col.key === 'password'))
  assert.equal(sheets[0].columns.length, 22)
  assert.ok(sheets[0].rows.every((row) => row.length === 22))
  assert.equal(sheets[0].dataValidations.length, 9)
  assert.deepEqual(
    sheets.filter((sheet) => sheet.hidden).map((sheet) => sheet.name),
    [BULK_LOOKUP_SHEET_NAMES.orgs, BULK_LOOKUP_SHEET_NAMES.positions, BULK_LOOKUP_SHEET_NAMES.roles],
  )
  // 旧样表说明与两张对照表不再写入可见工作表
  assert.ok(!sheets.some((sheet) => !sheet.hidden && sheet.name.includes('对应表')))
  assert.deepEqual(sheets[0].rows[1].slice(0, 2), ['2509332233', '2509332233'])

  const fields = {
    uid: '1001', username: 'Student001A', name: '张三', gender: '男',
    org1: '支部', identity1: '党员', role1: '党组织成员',
    org2: '', identity2: '', org3: '', identity3: '', role2: '', role3: '',
    partyNo: '123', joinTime: '2020-01-01', phone: '13800000000', email: 'test@example.com',
    birthday: '2000-01-01', ethnic: '汉族', nativePlace: '籍贯', householdLocation: '所在地', householdType: '城镇',
  }
  const row = BULK_TEMPLATE_COLUMNS.map((col) => fields[col.key] ?? '')
  const params = { startRow: 5, orgs, positions, roles, t: (key) => key }
  const result = analyzeMemberRows({ ...params, rows: [sheets[0].columns.map((col) => col.header), ...sheets[0].rows, row] })
  for (const locale of Object.values(messages)) {
    const headers = BULK_TEMPLATE_COLUMNS.map((col) => col.labelKey.split('.').reduce((value, key) => value[key], locale))
    assert.deepEqual(analyzeMemberRows({ ...params, rows: [headers, [], [], [], row] }), result)
  }
  assert.equal(result.issues.length, 0)
  const member = result.members[0]
  for (const key of ['name', 'gender', 'partyNo', 'joinTime', 'phone', 'email', 'birthday', 'ethnic', 'nativePlace', 'householdLocation', 'householdType']) {
    assert.equal(member[key], fields[key])
  }
  const payload = toImportItem(member)
  assert.deepEqual(payload.role_ids, [15])
  assert.equal(payload.user_id, 1001)
  assert.equal(payload.user.uid, 1001)
  assert.equal(payload.user.username, 'Student001A')
  assert.equal(member.password, '')
  assert.deepEqual(member.orgIdentities, [{ orgId: 10, positions: ['member'] }])
})

test('多组织与多角色分别填写在第 2、3 组时能正确合并', () => {
  const orgs = [
    { id: 10, code: 'BRANCH', name: '支部', parent_id: null },
    { id: 11, code: 'COLLEGE', name: '学院党委', parent_id: null },
  ]
  const positions = [
    { code: 'member', name: '党员', organization_id: 10, usage_scope: 'self_only' },
    { code: 'committee', name: '党委委员', organization_id: 11, usage_scope: 'self_only' },
  ]
  const roles = [
    { id: 15, name: '党组织成员', code: 'PARTY_MEMBER' },
    { id: 16, name: '党组织审查员', code: 'PARTY_REVIEWER' },
  ]
  const fields = {
    uid: '1002', username: 'Student002B', name: '李四', gender: '女',
    org1: '支部', identity1: '党员', org2: '学院党委', identity2: '党委委员',
    role1: '党组织成员', role2: '党组织审查员',
  }
  const row = BULK_TEMPLATE_COLUMNS.map((col) => fields[col.key] ?? '')
  const headers = BULK_TEMPLATE_COLUMNS.map((col) => col.labelKey.split('.').reduce((value, key) => value[key], messages.zh))
  const result = analyzeMemberRows({
    startRow: 5, orgs, positions, roles, t: (key) => key,
    rows: [headers, [], [], [], row],
  })
  assert.equal(result.issues.length, 0)
  assert.deepEqual(result.members[0].orgIdentities, [
    { orgId: 10, positions: ['member'] },
    { orgId: 11, positions: ['committee'] },
  ])
  assert.deepEqual(result.members[0].roleIds, [15, 16])
})

test('内部ID与登录用户名分别校验，新旧中英文表头均可解析', () => {
  const params = { startRow: 2, orgs: [{ id: 10, code: 'BRANCH' }],
    positions: [{ code: 'member', organization_id: 10 }], roles: [], t: (key) => key }
  const fields = ['张三', '男', '10:member']
  for (const locale of Object.values(messages)) {
    const headers = [locale.bulkMembers.col.uid, locale.bulkMembers.col.username]
    const { issues, members } = analyzeMemberRows({ ...params, rows: [headers,
      ['21', '001A', ...fields], ['21', '002B', ...fields], ['22', '001A', ...fields],
      ['23A', 'valid', ...fields], ['2509332233', '', ...fields], ['25', '2509332233', ...fields],
    ] })
    assert.deepEqual(members.map(({ uid, username }) => [uid, username]), [[21, '001A'], [2509332233, '2509332233']])
    assert.deepEqual(issues.map((issue) => issue.message), [
      'bulkMembers.check.uidDuplicate', 'bulkMembers.check.usernameDuplicate',
      'bulkMembers.check.uidInvalid', 'bulkMembers.check.usernameDuplicate',
    ])
  }
  for (const header of ['登录账号名（工号/学号）', 'Login account (staff/student no.)']) {
    const { members, issues } = analyzeMemberRows({ ...params, rows: [[header], ['21', ...fields]] })
    assert.equal(issues.length, 0)
    assert.deepEqual([members[0].uid, members[0].username, members[0].name], [21, '21', '张三'])
  }
})
