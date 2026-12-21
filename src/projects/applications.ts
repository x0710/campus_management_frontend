/** 联合开发的端口按应用顺序分配。管理端的角色与门户仍由 projects/index.ts 定义。 */
export const APPLICATIONS = ['party', 'campus', 'hpw'] as const
export type Application = (typeof APPLICATIONS)[number]
