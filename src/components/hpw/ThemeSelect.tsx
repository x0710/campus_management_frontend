import { useMount } from '../../hooks/hpw/useMount'
import { Check, ChevronDown } from 'lucide-react'
import { useRef } from 'react'
import { clsx } from 'clsx'
import { useField, derived, afterPaint } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'
import './ThemeSelect.css'

interface Props {
  modelValue: string
  options: { value: string; label: string }[]
  placeholder?: string
  name?: string
  ariaLabel?: string
  onModelValueChange?: (value: string) => void
}
const ThemeSelect = observer(function ThemeSelect(props: Props) {
  const open = useField(false)
  const activeIndex = useField(-1)
  const root = useRef<HTMLDivElement | null>(null)
  const list = useRef<HTMLUListElement | null>(null)
  const current = derived(() => props.options.find((o) => o.value === props.modelValue) || null)
  const label = derived(() => current.value?.label || props.placeholder || '请选择')
  function toggle() {
    open.value = !open.value
    if (open.value) {
      activeIndex.value = Math.max(
        0,
        props.options.findIndex((o) => o.value === props.modelValue),
      )
      void afterPaint(scrollToActive)
    }
  }
  function choose(value: string) {
    props.onModelValueChange?.(value)
    open.value = false
  }
  function scrollToActive() {
    const box = list.current
    if (!box) return
    const el = box.querySelector<HTMLElement>('[data-active="true"]')
    if (el) box.scrollTop = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2
  }
  function onKey(event: React.KeyboardEvent) {
    if (!open.value && (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown')) {
      event.preventDefault()
      toggle()
      return
    }
    if (!open.value) return
    if (event.key === 'Escape') {
      open.value = false
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      activeIndex.value = (activeIndex.value + delta + props.options.length) % props.options.length
      void afterPaint(scrollToActive)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const picked = props.options[activeIndex.value]
      if (picked) choose(picked.value)
    }
  }
  function onDocPointer(event: PointerEvent) {
    if (!open.value) return
    const target = event.target as Node | null
    if (target && root.current && !root.current.contains(target)) open.value = false
  }
  useMount(() => {
    document.addEventListener('pointerdown', onDocPointer, true)
    return () => document.removeEventListener('pointerdown', onDocPointer, true)
  })

  return (
    <>
      <div ref={root} className={clsx('ts-select', { open: open.value })} onKeyDown={onKey}>
        <button
          type="button"
          aria-label={props.ariaLabel}
          aria-expanded={open.value}
          aria-haspopup="listbox"
          className="ts-select__button"
          onClick={() => {
            toggle()
          }}
        >
          <span className={clsx('ts-select__label', { placeholder: !current.value })}>{label.value}</span>
          <ChevronDown size={15} className="ts-select__chevron" />
        </button>
        {props.name ? <input type="hidden" name={props.name} value={props.modelValue} /> : null}
        {open.value ? (
          <ul
            ref={list}
            role="listbox"
            aria-activedescendant={`opt-${activeIndex.value}`}
            className="ts-select__list"
          >
            {props.options.map((option, index) => (
              <li
                id={`opt-${index}`}
                key={option.value}
                role="option"
                aria-selected={option.value === props.modelValue}
                data-active={index === activeIndex.value}
                className="ts-select__option"
                onPointerEnter={() => {
                  activeIndex.value = index
                }}
                onClick={() => {
                  choose(option.value)
                }}
              >
                <span>{option.label}</span>
                {option.value === props.modelValue ? <Check size={14} /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  )
})

export default ThemeSelect
