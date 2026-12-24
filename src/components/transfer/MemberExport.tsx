import { queryOrgMembers } from '../../api/organizations'
import type { CreatedDateQuery } from '../../api/types/common'
import { resolveUserNames } from '../../api/userNames'
import { groupOrganizationMembers, type UserMemberRow } from '../../utils/userOrganization'
import { allPages } from '../../utils/transfer/exportRows'
import DataTransfer from './DataTransfer'

interface Props {
  orgId: number
  dates: CreatedDateQuery
  filtered?: UserMemberRow[]
  loading: boolean
}

export default function MemberExport({ orgId, dates, filtered, loading }: Props) {
  return <DataTransfer key={orgId} name={['组织成员', 'Members']} disabled={loading}
    fields={{ user_id: '用户 ID', name: '姓名', positions: '职位编码', workplaces: '工作地点' }}
    rows={async current => {
      const members = filtered ?? groupOrganizationMembers(
        await allPages(p => queryOrgMembers(orgId, { ...dates, ...p }, true))(current))
      const { names, error } = await resolveUserNames(members.map(m => m.user_id), current)
      if (error) throw error
      return members.map(m => ({ ...m, name: names.get(m.user_id) }))
    }} />
}
