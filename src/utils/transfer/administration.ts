import { createRole, createPermission } from '../../api/rbac'
import { createOrganization } from '../../api/organizations'
import { createPosition } from '../../api/positions'
import { defineImport } from './workbook'
import { choice, integer, optional, text } from './fields'

const identity = { code: text(['编码', 'Code']), name: text(['名称', 'Name']) }
const description = optional(text(['说明', 'Description']))
const access = { ...identity, description }
export const roles = defineImport(['角色', 'Roles'], access, createRole, { unique: ['code'] })
export const permissions = defineImport(['权限', 'Permissions'], access, createPermission, { unique: ['code'] })
export const organizations = defineImport(['组织', 'Organizations'], {
  ...identity, parent_id: optional(integer(['上级组织 ID', 'Parent organization ID'])),
}, createOrganization, { unique: ['code'] })
export const positions = defineImport(['职位', 'Positions'], {
  ...identity, organization_id: integer(['组织 ID', 'Organization ID']),
  usage_scope: choice(['使用范围', 'Scope'], ['self_only', 'self_and_children', 'self_and_descendants']), description,
}, createPosition, { unique: ['code'] })
