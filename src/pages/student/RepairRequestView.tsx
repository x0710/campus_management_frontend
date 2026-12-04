/**
 * 学生端「宿舍报修」页面。
 *
 * 职责：提供页面标题卡片，并挂载可复用的报修工单面板（mode="mine"）；
 * 新建报修、状态筛选、关键词搜索、详情查看与补充说明均在面板内完成。
 * 页面采用 .data-page-view / .panel-card 固定布局（代码要求 23）。
 */
import RepairTicketsPanel from '../../components/RepairTicketsPanel'
import { useT } from '../../i18n'

/**
 * 学生端宿舍报修页面。
 * @returns 类型：Element
 */
export default function RepairRequestView() {
  const t = useT()

  return (
    <div className="data-page-view">
      <section className="panel-card repair-title-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('repair.mineTitle')}</h3>
        </header>
        <div className="panel-card-body">
          <p className="repair-title-hint">{t('repair.mineHint')}</p>
        </div>
      </section>
      <RepairTicketsPanel mode="mine" />
    </div>
  )
}
