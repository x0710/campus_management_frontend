/**
 * 学生端「申请中心」相关测试：
 * - 申请类型只保留启用中的校园模板（排除党建 party 与请假 leave 模板）；
 * - 提交申请借用成绩申报通道时，分数固定 0，事由与附件按表单原样上送；
 * - 申请中心的 URL 页签只接受 leave / general，非法值回退默认页签。
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import { createStudentApplication, listStudentApplicationTemplates } from '../src/api/studentApplications.ts'
import { http } from '../src/api/http.ts'
import {
  isStudentApplyTab,
  STUDENT_APPLY_DEFAULT_TAB,
  STUDENT_APPLY_TAB_GENERAL,
  STUDENT_APPLY_TAB_LEAVE,
} from '../src/config/studentApplication.ts'

const TEMPLATES = [
  { id: 1, code: 'leave_student', name: '学生请假申请', business_type: 'leave', enabled: 1 },
  { id: 2, code: 'grade_appeal', name: '成绩复核申请', business_type: 'grade', enabled: 1 },
  { id: 3, code: 'internship', name: '实习申请', business_type: 'internship', enabled: 1 },
  { id: 4, code: 'party_activity', name: '党建活动加分', business_type: 'party', enabled: 1 },
  { id: 5, code: 'course_drop', name: '退课申请', business_type: 'course', enabled: 0 },
]

test('申请类型只保留启用中的校园模板，排除党建与请假模板', async () => {
  const adapter = http.defaults.adapter
  const requests = []
  http.defaults.adapter = async config => {
    requests.push([config.url, config.params])
    return {
      config,
      status: 200,
      data: { data: TEMPLATES, total: TEMPLATES.length, page: 1, page_size: 100, total_pages: 1 },
    }
  }
  try {
    const list = await listStudentApplicationTemplates(undefined, true)
    assert.deepEqual(list.map(item => item.code), ['grade_appeal', 'internship'])
    assert.equal(requests[0][0], '/approvals/templates')
    assert.equal(requests[0][1].enabled, true)
  } finally {
    http.defaults.adapter = adapter
  }
})

test('提交申请固定 0 分，只上送模板、事由与附件', async () => {
  const adapter = http.defaults.adapter
  let posted = null
  http.defaults.adapter = async config => {
    posted = { url: config.url, body: JSON.parse(config.data) }
    return { config, status: 201, data: { id: 12, approval_instance_id: 34 } }
  }
  try {
    const res = await createStudentApplication({
      template_id: 2,
      reason: '课程成绩与卷面不一致',
      files: [7, 8],
    })
    assert.deepEqual(res, { id: 12, approval_instance_id: 34 })
    assert.equal(posted.url, '/party-scores')
    assert.deepEqual(posted.body, {
      template_id: 2,
      requested_score: '0',
      reason: '课程成绩与卷面不一致',
      files: [7, 8],
    })
    // 页面上不存在的分数字段只能是过渡通道要求的 0，不能出现其他分值
    assert.equal(posted.body.requested_score, '0')
  } finally {
    http.defaults.adapter = adapter
  }
})

test('申请中心的页签只接受请假与其他申请，非法值回退默认页签', () => {
  assert.equal(isStudentApplyTab(STUDENT_APPLY_TAB_LEAVE), true)
  assert.equal(isStudentApplyTab(STUDENT_APPLY_TAB_GENERAL), true)
  assert.equal(isStudentApplyTab('score'), false)
  assert.equal(isStudentApplyTab(null), false)
  assert.equal(STUDENT_APPLY_DEFAULT_TAB, STUDENT_APPLY_TAB_LEAVE)
})
