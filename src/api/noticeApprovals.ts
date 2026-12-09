/** 通知跳转：把审批类站内通知解析为对应的审批详情路由（代码要求 1）。 */

import { getPortalPath } from '../config/routes'
import { queryPartyScores } from './partyScores'
import type { Notice } from './types/notices'
import { parseApprovalNotice } from '../utils/noticeApproval'

export async function resolveApprovalNoticePath(notice: Notice, portalKey?: string): Promise<string | null> {
  const target = parseApprovalNotice(notice)
  if (!target) return null
  if ((portalKey === 'school' || portalKey === 'leader') && target.instanceId) {
    const module = portalKey === 'school' ? 'school_m6' : 'leader_m1'
    return `${getPortalPath(portalKey)}/approval-instances/${target.instanceId}?from=${module}`
  }
  const portal = portalKey === 'branch' || portalKey === 'academy' ? portalKey : 'party'
  const module = portal === 'party' ? 'party_m5' : `${portal}_m3`
  const base = getPortalPath(portal)
  if (target.stepId) {
    const instance = target.instanceId ? `&instance=${target.instanceId}` : ''
    return `${base}/party-score-approvals/${target.stepId}?from=${module}${instance}`
  }
  if (target.instanceId) {
    try {
      const result = await queryPartyScores({ approval_instance_id: target.instanceId, page: 1, page_size: 1 }, true)
      const score = result.data[0]
      if (score) return `${getPortalPath('party')}/party-scores/${score.id}?from=party_m4`
    } catch {
      // 旧通知或关联申请不可访问时，回退到本人审批列表。
    }
  }
  return `${base}/${module}`
}
