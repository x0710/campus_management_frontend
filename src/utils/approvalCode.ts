/** 使用 128 位随机值生成审批模板编码，兼容非 HTTPS 内网环境。 */
export function newApprovalCode() {
  return `approval_${Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('')}`
}
