/** 统一导入载荷：把解析后的成员行转换为后端批量导入的逐项请求体。 */

import type { ImportRoleMode, PartyProfileImportItem } from '../../api/partyProfileImports'
import type { ParsedMember } from '../bulkMemberCheck'
import { toProfileExtrasRequest, toUserUpdateRequest } from './payloads'
import { normalizeGender } from '../gender'

export function toImportItem(member: ParsedMember, roleMode: ImportRoleMode = 'merge'): PartyProfileImportItem {
  const gender = normalizeGender(member.gender)
  return {
    user_id: member.uid,
    user: { uid: member.uid, username: member.username, name: member.name || undefined, gender },
    changes: toUserUpdateRequest(member, true) ?? undefined,
    profile: toProfileExtrasRequest(member) ?? undefined,
    party: {
      ...(member.partyNo ? { party_no: Number(member.partyNo) } : {}),
      ...(member.joinTime ? { join_time: member.joinTime } : {}),
    },
    ...(member.roleIds.length ? { role_ids: member.roleIds, role_mode: roleMode } : {}),
    members: member.orgIdentities.flatMap((org) => org.positions.map((position) => ({
      organization_id: org.orgId, user_id: member.uid, position, workplace: '',
    }))),
  }
}
