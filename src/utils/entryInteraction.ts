/** 行内交互判定：行内按钮 / 链接 / 表单控件不触发整行进入。 */
export function isEntryActionTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(
    'button, a, input, textarea, select, [role="button"], [role="checkbox"], [role="switch"], .ant-select, .ant-checkbox-wrapper, .ant-popover, .approval-actions',
  ))
}
