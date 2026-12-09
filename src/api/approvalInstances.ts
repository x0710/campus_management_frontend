import { queryLeaves } from './leaves'
import { queryPartyScores } from './partyScores'
import type { CreatedDateQuery, PageQuery, PaginatedResponse } from './types/common'
import type { PartyScore } from './types/partyScores'
import type { LeaveStatus } from './types/leaves'
import { isPartyScoreDeduction } from '../utils/partyScore'

export interface InstanceRow {
  id: number
  instanceId?: number | null
  createdAt: string
  status?: LeaveStatus | null
  score?: PartyScore
  leaveType?: string
}

type Query = PageQuery & CreatedDateQuery

// 两个业务列表均由服务端按数据范围分页；加分摘要可能仅在详情中提供实例 ID。
export async function listInstances(project: 'party' | 'campus', query: Query, force?: boolean): Promise<PaginatedResponse<InstanceRow>> {
  if (project === 'party') {
    const result = await queryPartyScores(query, force)
    return { ...result, data: result.data.filter(score => !isPartyScoreDeduction(score)).map(score => ({
      id: score.id, instanceId: score.approval_instance_id, createdAt: score.created_at,
      status: score.approval_status, score,
    })) }
  }
  const { start_date, end_date, ...page } = query
  const result = await queryLeaves({ ...page, created_start_date: start_date, created_end_date: end_date }, force)
  return { ...result, data: result.data.map(leave => ({
    id: leave.id, instanceId: leave.approval_id, createdAt: leave.created_at,
    status: leave.status, leaveType: leave.leave_type,
  })) }
}
