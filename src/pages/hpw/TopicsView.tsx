import UserAvatar from '../../components/hpw/UserAvatar'
import UserName from '../../components/hpw/UserName'
import { CalendarDays, CheckCheck, ChevronRight, Send, Trash2 } from 'lucide-react'
import { db, day, time, now, nextId, chars, relativeTime } from '../../store/hpw/data'
import { me, admin, requireLogin, apiMode } from '../../composables/hpw/useSession'
import { askConfirm } from '../../composables/hpw/useModal'
import { wall, loadTopics, loadAnswers, sendAnswer, deleteAnswer } from '../../store/hpw/wall'
import type { Topic } from '../../types/hpw'
import { useEffect, Fragment } from 'react'
import { clsx } from 'clsx'
import { useChange, useField, derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  selectedTopicId: number | null
  onSelectedTopicIdChange: (value: number | null) => void
  onOpenTopic?: (topic: Topic) => void
  onToast?: (message: string) => void
}
const TopicsView = observer(function TopicsView(props: Props) {
  const topicAnswer = useField('')
  const topicAnonymous = useField(true)
  const busy = useField(false)
  const todayTopic = derived(() =>
    apiMode.value ? wall.today : db.topics.find((t) => t.day === day(new Date(time.value))) || null,
  )
  const allTopics = derived(() => (apiMode.value ? wall.topics : db.topics))
  const selectedTopic = derived(
    () => allTopics.value.find((t) => t.id === props.selectedTopicId) || todayTopic.value,
  )
  const topicAnswers = derived(() => {
    if (!selectedTopic.value) return []
    // 只展示「当前话题」的回答：切话题时旧请求的结果不会串到新话题下面
    if (apiMode.value)
      return wall.answersTopicId === selectedTopic.value.id
        ? [...wall.answers].sort((a, b) => b.id - a.id)
        : []
    // 本机数据补一个 is_mine，让模板只写一套判断。
    return db.answers
      .filter((a) => a.topic_id === selectedTopic.value!.id)
      .sort((a, b) => b.id - a.id)
      .map((a) => ({ ...a, is_mine: a.user_id === me.value?.id }))
  })
  const topicOwnAnswer = derived(() => {
    if (apiMode.value) {
      if (selectedTopic.value?.id === wall.today?.id)
        return wall.hasAnswered
          ? topicAnswers.value.find((a) => a.is_mine) || ({ id: -1 } as { id: number })
          : undefined
      return topicAnswers.value.find((a) => a.is_mine)
    }
    return topicAnswers.value.find((a) => a.is_mine)
  })
  const topicCount = (id: number) => {
    if (!apiMode.value) return db.answers.filter((a) => a.topic_id === id).length
    // 列表接口自带 answer_count，直接用它，别再靠「当前选中项」瞎猜
    const fromList = allTopics.value.find((t) => t.id === id)?.answer_count
    if (typeof fromList === 'number') return fromList
    if (id === wall.today?.id) return wall.todayAnswerCount
    if (id === wall.answersTopicId) return topicAnswers.value.length
    return 0
  }
  /**
   * 进入页面 / 今日话题加载完成 / 手动切换话题，都要把回答列表对齐到当前话题。
   * 旧代码只有 watch(selectedTopicId) 且没有 immediate：首次进入时 selectedTopicId 是
   * null，永远没人调用 loadAnswers，于是顶部有 N 条、列表却是「还没有回答」。
   */
  const currentTopicId = derived(() => selectedTopic.value?.id ?? null)
  useChange(
    currentTopicId.value,
    (id) => {
      if (!apiMode.value || !id || id === wall.answersTopicId) return
      void loadAnswers(id)
    },
    true,
  )
  useChange(apiMode.value, (on) => {
    if (on) void loadTopics()
  })
  function openTopic(topic: Topic) {
    props.onSelectedTopicIdChange(topic.id)
    topicAnswer.value = ''
    props.onOpenTopic?.(topic)
  }
  async function answerTopic() {
    if (!requireLogin() || !selectedTopic.value) return
    if (selectedTopic.value.day !== day()) return props.onToast?.('只能回答今天的话题')
    if (topicOwnAnswer.value) return props.onToast?.('每个话题只能保留一条回答')
    if (!chars(topicAnswer.value) || chars(topicAnswer.value) > 100)
      return props.onToast?.('回答需要 1–100 个字')
    if (apiMode.value) {
      if (busy.value) return
      busy.value = true
      try {
        await sendAnswer(selectedTopic.value.id, topicAnswer.value.trim(), topicAnonymous.value)
        topicAnswer.value = ''
        props.onToast?.('你的回答已发布')
      } catch (error) {
        props.onToast?.((error as Error).message || '发布失败')
      } finally {
        busy.value = false
      }
      return
    }
    db.answers.push({
      id: nextId(),
      topic_id: selectedTopic.value.id,
      user_id: me.value!.id,
      nickname: me.value!.nickname,
      content: topicAnswer.value.trim(),
      anonymous: topicAnonymous.value,
      created_at: now(),
    })
    topicAnswer.value = ''
    props.onToast?.('你的回答已发布')
  }
  function removeAnswer(id: number) {
    askConfirm('删除这条回答吗？当天可以重新回答。', async () => {
      if (apiMode.value) {
        if (!selectedTopic.value) return
        try {
          await deleteAnswer(id, selectedTopic.value.id)
          props.onToast?.('回答已删除')
        } catch (error) {
          props.onToast?.((error as Error).message || '删除失败')
        }
        return
      }
      db.answers = db.answers.filter((a) => a.id !== id)
      props.onToast?.('回答已删除')
    })
  }
  const canDelete = (answer: { user_id: number; is_mine?: boolean }) =>
    apiMode.value ? !!answer.is_mine || !!admin.value : answer.user_id === me.value?.id || !!admin.value
  useEffect(() => {
    if (apiMode.value) void loadTopics()
  }, [])

  return (
    <>
      {selectedTopic.value ? (
        <section className="topic-main panel">
          <div className="topic-date">
            <CalendarDays size={17} />
            {selectedTopic.value.day}
            {selectedTopic.value.day === day() ? <span className="tag">今天</span> : null}
          </div>
          <h2>{selectedTopic.value.content}</h2>
          <p className="muted">{topicCount(selectedTopic.value.id)} 位同学留下了回答</p>
          {selectedTopic.value.day === day() ? (
            <div className="topic-answer-form">
              {!topicOwnAnswer.value ? (
                <Fragment>
                  {
                    <label htmlFor="topic-answer" className="sr-only">
                      你的话题回答
                    </label>
                  }
                  <textarea
                    id="topic-answer"
                    value={topicAnswer.value}
                    onChange={(event) => {
                      topicAnswer.value = event.currentTarget.value
                    }}
                    rows={3}
                    maxLength={100}
                    placeholder="一句话，分享你的答案…"
                  />
                  <div className="form-inline">
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={topicAnonymous.value}
                        onChange={(event) => {
                          topicAnonymous.value = event.currentTarget.checked
                        }}
                      />
                      匿名回答
                    </label>
                    <span className="muted">{chars(topicAnswer.value)}/100</span>
                    <button
                      disabled={chars(topicAnswer.value) > 100 || busy.value}
                      className="button primary compact"
                      onClick={() => {
                        answerTopic()
                      }}
                    >
                      <Send size={15} />
                      发布回答
                    </button>
                  </div>
                </Fragment>
              ) : (
                <p className="success-line">
                  <CheckCheck size={17} />
                  你已经回答过今天的话题了。
                </p>
              )}
            </div>
          ) : (
            <p className="inline-note">这个话题已结束，你仍然可以阅读大家的回答。</p>
          )}
        </section>
      ) : (
        <div className="empty-state">
          <CalendarDays size={32} />
          <h2>今天的话题还在路上</h2>
          <p>先回顾之前的话题，看看大家怎么说。</p>
        </div>
      )}
      {selectedTopic.value ? (
        <section className="panel answer-list">
          <div className="section-heading">
            <h2>同学们的回答</h2>
            <span>{topicAnswers.value.length}</span>
          </div>
          {topicAnswers.value.map((answer) => (
            <article key={answer.id} className="answer-row">
              <UserAvatar
                userId={answer.user_id}
                nickname={answer.nickname}
                anonymous={answer.anonymous}
                link
              />
              <div>
                <strong>
                  <UserName userId={answer.user_id} nickname={answer.nickname} anonymous={answer.anonymous} />
                </strong>
                <small>{relativeTime(answer.created_at)}</small>
                <p>{answer.content}</p>
              </div>
              {canDelete(answer) ? (
                <button
                  aria-label="删除话题回答"
                  className="icon-button"
                  onClick={() => {
                    removeAnswer(answer.id)
                  }}
                >
                  <Trash2 size={15} />
                </button>
              ) : null}
            </article>
          ))}
          {!topicAnswers.value.length ? (
            <p className="quiet-empty">还没有回答，来分享第一个答案吧。</p>
          ) : null}
        </section>
      ) : null}
      <section className="panel history-topics">
        <div className="section-heading">
          <h2>话题回顾</h2>
          <span>按日期排列</span>
        </div>
        {allTopics.value
          .filter((t) => t.day <= day())
          .sort((a, b) => b.day.localeCompare(a.day))
          .map((topic) => (
            <button
              key={topic.id}
              className={clsx('history-row', { selected: selectedTopic.value?.id === topic.id })}
              onClick={() => {
                openTopic(topic)
              }}
            >
              <span>
                <small>{topic.day}</small>
                <strong>{topic.content}</strong>
              </span>
              <span>
                {topicCount(topic.id)} 个回答 <ChevronRight size={16} />
              </span>
            </button>
          ))}
      </section>
    </>
  )
})

export default TopicsView
