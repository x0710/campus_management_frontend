import { UserRound } from 'lucide-react'
import UserAvatar from './UserAvatar'
import AvatarCropper from './AvatarCropper'
import { me, apiMode } from '../../composables/hpw/useSession'
import { savePublicProfile, savePublicAvatar } from '../../composables/hpw/useSocial'
import { myAvatar } from '../../store/hpw/profile'
import { COLLEGES } from '../../config/hpw/colleges'
import ThemeSelect from './ThemeSelect'
import { useChange, useField } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  onToast?: (message: string) => void
}
const ProfileEditor = observer(function ProfileEditor(props: Props) {
  const nickname = useField(''),
    college = useField(''),
    major = useField(''),
    entryYear = useField(''),
    bio = useField(''),
    avatar = useField(''),
    error = useField(''),
    dirty = useField(false)
  const cropPending = useField(false),
    busy = useField(false)
  const cropVersion = useField(0)
  function reset() {
    const p = me.value
    nickname.value = p?.nickname || ''
    college.value = p?.college || ''
    major.value = p?.major || ''
    entryYear.value = p?.entry_year ? String(p.entry_year) : ''
    bio.value = p?.bio || ''
    avatar.value = apiMode.value ? myAvatar.value : p?.avatar || ''
    error.value = ''
    dirty.value = false
    cropPending.value = false
    cropVersion.value++
  }
  useChange(me.value?.id, reset, true)
  useChange(myAvatar.value, (value) => {
    if (apiMode.value && !cropPending.value) avatar.value = value
  })
  function applyAvatar(value: string) {
    avatar.value = value
    error.value = ''
    props.onToast?.('头像已更新')
  }
  async function removeAvatar() {
    error.value = await savePublicAvatar('')
    if (!error.value) {
      avatar.value = ''
      props.onToast?.('已恢复默认头像')
    }
  }
  function draftInput(event: React.SyntheticEvent) {
    if ((event.target as HTMLInputElement).type !== 'file') {
      dirty.value = true
      error.value = ''
    }
  }
  async function save() {
    if (cropPending.value) {
      error.value = '请先使用或取消当前头像裁剪，再保存资料'
      return
    }
    if (busy.value) return
    busy.value = true
    try {
      // 真实模式下后端只有昵称档案，其余字段没有对应存储，界面已隐藏。
      error.value = await savePublicProfile({
        nickname: nickname.value,
        college: college.value,
        major: major.value,
        entry_year: entryYear.value ? Number(entryYear.value) : null,
        bio: bio.value,
        avatar: avatar.value,
      })
      if (!error.value) {
        dirty.value = false
        props.onToast?.(apiMode.value ? '昵称已保存' : '个人资料已保存，历史内容保持发布时的昵称')
      }
    } finally {
      busy.value = false
    }
  }

  return (
    <>
      <section className="panel settings-panel public-profile-editor">
        <div className="section-heading">
          <h2>个人资料</h2>
          <UserRound size={18} />
        </div>
        <p>头像确认后立即更新，其他资料填写后保存。</p>
        <form
          className="public-profile-form"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
          onInput={draftInput}
        >
          <div className="profile-avatar-editor">
            <UserAvatar
              userId={me.value?.id}
              nickname={nickname.value}
              source={avatar.value}
              className="profile-avatar"
            />
            <div>
              <AvatarCropper
                key={`${me.value?.id}-${cropVersion.value}`}
                saveAvatar={savePublicAvatar}
                onApply={applyAvatar}
                onPending={(event) => {
                  cropPending.value = event
                }}
              />
              {avatar.value ? (
                <button
                  type="button"
                  className="text-button danger"
                  onClick={() => {
                    removeAvatar()
                  }}
                >
                  移除头像
                </button>
              ) : null}
            </div>
          </div>
          <div className="profile-input-grid">
            {
              <label htmlFor="nickname">
                校园昵称
                <input
                  id="nickname"
                  value={nickname.value}
                  onChange={(event) => {
                    nickname.value = event.currentTarget.value
                  }}
                  maxLength={48}
                  autoComplete="nickname"
                />
                <small>1–24 个字，历史帖子保留原昵称。</small>
              </label>
            }
            <label>
              学院{' '}
              <ThemeSelect
                modelValue={college.value}
                onModelValueChange={(value) => {
                  college.value = value
                }}
                name="college"
                aria-label="学院"
                options={[
                  { value: '', label: '不显示学院' },
                  ...COLLEGES.map((c) => ({ value: c, label: c })),
                ]}
              />
              <small>选填。选了以后，你发的帖子右上角会带上学院标签；匿名帖不显示。</small>
            </label>
            <label>
              专业
              <input
                value={major.value}
                onChange={(event) => {
                  major.value = event.currentTarget.value
                }}
                name="major"
                maxLength={80}
                placeholder="选填，例如：软件工程"
              />
            </label>
            <label>
              入学年份
              <input
                value={entryYear.value}
                onChange={(event) => {
                  entryYear.value = event.currentTarget.value
                }}
                name="entryYear"
                type="number"
                min="1990"
                max={new Date().getFullYear() + 1}
                placeholder="选填，例如：2024"
              />
            </label>
          </div>
          <label>
            个人简介
            <textarea
              value={bio.value}
              onChange={(event) => {
                bio.value = event.currentTarget.value
              }}
              name="bio"
              rows={3}
              maxLength={400}
              placeholder="介绍一下自己，或写下最近喜欢的事。"
            />
            <small>{Array.from(bio.value.trim()).length} / 200</small>
          </label>
          {apiMode.value ? (
            <p className="profile-field-note">
              昵称和头像存在校园服务器；<b>学院、专业、入学年份、简介暂时只存在这台浏览器</b>
              （后端还没有对应字段，换设备会丢）。
            </p>
          ) : (
            <p className="profile-field-note">
              以上资料会展示在你的主页。学院、专业、入学年份和简介都可以留空；匿名内容不关联主页或头像。
            </p>
          )}
          {error.value ? (
            <p role="alert" className="form-error">
              {error.value}
            </p>
          ) : null}
          <div className="profile-save-actions">
            <button type="submit" disabled={busy.value} className="button primary">
              保存资料
            </button>
            {dirty.value ? (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  reset()
                }}
              >
                放弃未保存修改
              </button>
            ) : null}
          </div>
        </form>
      </section>
    </>
  )
})

export default ProfileEditor
