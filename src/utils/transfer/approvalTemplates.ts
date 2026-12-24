import { getCurrentUser } from '../../api/auth'
import { createApprovalTemplate } from '../../api/approvalmodel'
import { listUserOrganizations } from '../../api/organizations'
import { PARTY_TEMPLATE_BUSINESS_TYPE } from '../../config/partyDeclaration'
import { newApprovalCode } from '../approvalCode'
import { integer, optional, text } from './fields'
import { defineImport, inScope } from './workbook'

export function approvalTemplates(partyOnly: boolean) {
  const spec = defineImport(['审批模板', 'Approval templates'], {
    organization_id: integer(['组织 ID', 'Organization ID']), name: text(['模板名称', 'Name']),
    business_type: text(['业务类型', 'Business type']), description: optional(text(['说明', 'Description'])),
  }, row => createApprovalTemplate({ ...row, enabled: false, code: newApprovalCode() }), {
    warning: ['批量创建停用的模板，请在详情中配置审批步骤后启用。', 'Templates start disabled. Configure steps before enabling.'],
    check(row, tr) {
      if ((row.business_type === PARTY_TEMPLATE_BUSINESS_TYPE) !== partyOnly) {
        throw new Error(tr('业务类型与当前门户不符', 'Wrong business type for this portal'))
      }
    },
  })
  return { ...spec, prepare: async () => {
    const mine = await listUserOrganizations((await getCurrentUser()).uid)
    return inScope(spec, 'organization_id', new Set(mine.map(o => o.organization_id)))
  } }
}
