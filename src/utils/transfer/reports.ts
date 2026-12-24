export const applicationFields = {
  id: '申请 ID', user_id: '申请人 ID', template_id: '模板 ID', approval_status: '审批状态',
  approval_instance_id: '审批实例 ID', created_at: '创建时间',
}
export const partyScoreFields = { ...applicationFields, requested_score: '申请分数', approved_score: '核定分数' }
export const leaveFields = {
  id: '请假 ID', leave_type: '请假类型', start_time: '开始时间', end_time: '结束时间',
  approval_id: '审批实例 ID', status: '状态', created_at: '创建时间',
}
export const violationFields = {
  id: '记录 ID', title: '标题', category: '类别', severity: '严重程度', occurred_at: '发生时间', location: '地点', description: '描述',
}
export const approvalFields = {
  id: '步骤 ID', instance_id: '审批实例 ID', organization_id: '组织 ID', step_order: '步骤顺序',
  approver_id: '审批人 ID', status: '状态', started_at: '开始时间', finished_at: '结束时间', created_at: '创建时间',
}
