/**
 * 资料端「宿舍报修受理」页面。
 *
 * 职责：提供页面标题卡片，并挂载可复用的报修工单面板（mode="queue"）；
 * 受理队列统计、状态筛选、关键词搜索、详情查看以及接单 / 退回 / 提交处理结果
 * 等操作均在面板内完成。页面采用 .data-page-view / .panel-card 固定布局（代码要求 23）。
 */
import RepairTicketsPanel from '../../components/RepairTicketsPanel'
import { useT } from '../../i18n'

/**
 * 资料端宿舍报修受理页面。
 * @returns 类型：Element
 */
export default function RepairQueueView() {
  const t = useT()

  return (
    <div className="data-page-view">
      <section className="panel-card repair-title-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('repair.queueTitle')}</h3>
        </header>
        <div className="panel-card-body">
          <p className="repair-title-hint">{t('repair.queueHint')}</p>
        </div>
      </section>
      <RepairTicketsPanel mode="queue" />
    </div>
  )
}
