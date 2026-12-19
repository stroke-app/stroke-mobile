import { type Ref, useCallback, useEffect, useRef, useState } from 'react'
import { FocusedInput } from 'app-strokekit'
import { Text, TextInput, View, type TextInputEdit, type TextInputRef } from 'nitro-ui-renderer'

import { Icon, type IconName } from './Icon'
import { Pressable } from './Pressable'
import { useTheme } from './theme'
import { rem, TEXT } from './typography'

/** Keyboard behavior for a field; applied natively when it gains focus. */
export interface FieldTraits {
  readonly secure?: boolean
  readonly autocorrect?: boolean
  readonly monospace?: boolean
}

/**
 * Applies `traits` to the field whenever it has the keyboard, and calls
 * `onSubmit` when return is pressed in it. Returns the ref to pass to the input.
 */
export function useFieldTraits(traits: Required<FieldTraits>, onSubmit?: () => void, outer?: Ref<TextInputRef>) {
  const ref = useRef<TextInputRef | null>(null)
  const latest = useRef({ traits, onSubmit })
  latest.current = { traits, onSubmit }
  const apply = useCallback(() => {
    if (ref.current?.isFocused === true) FocusedInput.configure({ ...latest.current.traits })
  }, [])
  useEffect(apply, [apply, traits.secure, traits.autocorrect, traits.monospace])
  useEffect(() => {
    if (onSubmit === undefined) return
    const sub = FocusedInput.addOnSubmitListener(() => {
      if (ref.current?.isFocused === true) latest.current.onSubmit?.()
    })
    return () => sub.remove()
  }, [onSubmit === undefined])
  const setRef = useCallback(
    (r: TextInputRef | null) => {
      ref.current = r
      if (typeof outer === 'function') outer(r)
      else if (outer != null) (outer as { current: TextInputRef | null }).current = r
    },
    [outer],
  )
  return { setRef, apply, ref }
}

/** A labelled single-line field, with an inline error under it. */
export function Field(props: {
  readonly label: string
  readonly placeholder?: string
  readonly defaultValue?: string
  readonly onChange: (text: string) => void
  readonly transform?: (edit: TextInputEdit) => string
  readonly inputRef?: Ref<TextInputRef>
  /** Hidden text with a show/hide button, no autocorrect. */
  readonly secure?: boolean
  readonly autocorrect?: boolean
  readonly monospace?: boolean
  readonly onSubmit?: () => void
  readonly error?: string | null
}) {
  const theme = useTheme()
  const [hidden, setHidden] = useState(props.secure === true)
  const traits = {
    secure: hidden,
    autocorrect: props.autocorrect ?? props.secure !== true,
    monospace: props.monospace ?? false,
  }
  const { setRef, apply, ref } = useFieldTraits(traits, props.onSubmit, props.inputRef)
  const error = props.error ?? null
  return (
    <View layout={{ gap: rem(0.4) }}>
      <Text fontSize={TEXT.footnote} fontWeight="medium" color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ paddingLeft: rem(0.5) }}>
        {props.label}
      </Text>
      <View
        layout={{ flexDirection: 'row', alignItems: 'center', height: 50, paddingLeft: rem(1), paddingRight: props.secure === true ? 3 : rem(1), borderWidth: 1 }}
        style={{ background: theme.input, borderColor: error === null ? theme.inputBorder : theme.dangerForeground, cornerRadius: 16 }}
      >
        <TextInput
          ref={setRef}
          placeholder={props.placeholder}
          defaultValue={props.defaultValue}
          onTextChanged={(c) => props.onChange(c.text)}
          onSelectionChanged={apply}
          onBeforeTextChange={props.transform}
          layout={{ flex: 1, height: 48 }}
        />
        {props.secure === true ? (
          <Pressable
            onPress={() => {
              setHidden((h) => !h)
              ref.current?.focus()
            }}
            layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={hidden ? 'eye' : 'eye-off'} size={18} color={theme.iconMuted} />
          </Pressable>
        ) : null}
      </View>
      {error === null ? null : (
        <Text fontSize={TEXT.footnote} color={theme.dangerForeground} layout={{ paddingLeft: rem(0.5) }}>
          {error}
        </Text>
      )}
    </View>
  )
}

/**
 * The search pill. Typing calls `onChange` after `debounceMs` of quiet; the
 * clear button empties it at once.
 */
export function SearchField(props: {
  readonly placeholder: string
  readonly onChange: (text: string) => void
  readonly defaultValue?: string
  readonly debounceMs?: number
}) {
  const theme = useTheme()
  const [hasText, setHasText] = useState((props.defaultValue ?? '') !== '')
  const latest = useRef(props.onChange)
  latest.current = props.onChange
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const { setRef, apply, ref } = useFieldTraits(SEARCH_TRAITS)
  const emit = (text: string, now: boolean) => {
    clearTimeout(timer.current)
    if (now) latest.current(text)
    else timer.current = setTimeout(() => latest.current(text), props.debounceMs ?? 250)
  }
  return (
    <View
      layout={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 12, paddingRight: 0 }}
      style={{ background: theme.groupedCard, cornerRadius: 22 }}
    >
      <Icon name="search" size={17} color={theme.iconMuted} />
      <TextInput
        ref={setRef}
        placeholder={props.placeholder}
        defaultValue={props.defaultValue}
        onSelectionChanged={apply}
        onTextChanged={(c) => {
          setHasText(c.text !== '')
          emit(c.text, c.text === '')
        }}
        layout={{ flex: 1, height: 44 }}
      />
      {hasText ? (
        <Pressable
          onPress={() => {
            ref.current?.setText('')
            setHasText(false)
            emit('', true)
          }}
          layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <View layout={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }} style={{ background: theme.tertiary, cornerRadius: 10 }}>
            <Icon name="x" size={13} color={theme.groupedCard} />
          </View>
        </Pressable>
      ) : (
        <View layout={{ width: 8 }} />
      )}
    </View>
  )
}

const SEARCH_TRAITS = { secure: false, autocorrect: false, monospace: false } as const

/** A small pill button (schema, sort, SQL). The pill is 34 pt; the tap target is 44. */
export function Chip(props: { readonly icon: IconName; readonly title: string; readonly onPress: () => void; readonly trailing?: IconName; readonly disabled?: boolean }) {
  const theme = useTheme()
  return (
    <Pressable onPress={props.onPress} disabled={props.disabled} feedback="spring" layout={{ height: 44, justifyContent: 'center' }}>
      <View
        layout={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingLeft: 12, paddingRight: props.trailing === undefined ? 14 : 10 }}
        style={{ background: theme.groupedCard, cornerRadius: 17, opacity: props.disabled === true ? 0.5 : 1 }}
      >
        <Icon name={props.icon} size={15} color={theme.iconMuted} />
        <Text fontSize={TEXT.label} color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
          {props.title}
        </Text>
        {props.trailing === undefined ? null : <Icon name={props.trailing} size={14} color={theme.iconMuted} />}
      </View>
    </Pressable>
  )
}

/**
 * Grey placeholders shaped like the rows that are coming, so the layout
 * doesn't jump when they land. `lines` per row; widths vary so they read as text.
 */
export function SkeletonRows(props: { readonly count: number; readonly lines?: 1 | 2 | 3; readonly card?: boolean }) {
  const theme = useTheme()
  const lines = props.lines ?? 1
  const rows = Array.from({ length: props.count }, (_, i) => i)
  const bar = (w: string | number, h: number, key: number) => (
    <View key={key} layout={{ width: w as never, height: h }} style={{ background: theme.skeleton, cornerRadius: h / 2 }} />
  )
  const body = (i: number) => (
    <View layout={{ gap: 8, paddingHorizontal: rem(1), paddingVertical: rem(0.9) }}>
      {bar(`${55 + ((i * 17) % 30)}%`, 12, 0)}
      {lines > 1 ? bar(`${35 + ((i * 23) % 40)}%`, 10, 1) : null}
      {lines > 2 ? bar(`${45 + ((i * 11) % 35)}%`, 10, 2) : null}
    </View>
  )
  return props.card === true ? (
    <View layout={{ paddingHorizontal: 16, gap: 10, paddingTop: 10 }}>
      {rows.map((i) => (
        <View key={i} style={{ background: theme.groupedCard, cornerRadius: 20 }}>
          {body(i)}
        </View>
      ))}
    </View>
  ) : (
    <View layout={{ paddingHorizontal: 16, paddingTop: 10 }}>
      <View layout={{ overflow: 'hidden' }} style={{ background: theme.groupedCard, cornerRadius: 20 }}>
        {rows.map((i) => (
          <View key={i}>
            {i === 0 ? null : <View layout={{ height: 1, marginLeft: rem(1) }} style={{ background: theme.separator }} />}
            {body(i)}
          </View>
        ))}
      </View>
    </View>
  )
}

/** A full-width button: `prominent` for the main action, `plain` otherwise. */
export function Button(props: {
  readonly title: string
  readonly onPress: () => void
  readonly variant?: 'prominent' | 'plain' | 'danger'
  readonly icon?: IconName
  readonly disabled?: boolean
  readonly busy?: boolean
}) {
  const theme = useTheme()
  const variant = props.variant ?? 'prominent'
  // Unavailable reads as the neutral fill with a dimmed label, the way iOS draws
  // a disabled filled button. Fading the variant instead turned the near-white
  // prominent fill into a murky gray slab on the dark theme. Busy keeps its
  // colours: it's working, not unavailable.
  const off = props.disabled === true && props.busy !== true
  const bg = off ? theme.groupedCard : variant === 'prominent' ? theme.prominent : variant === 'danger' ? theme.danger : theme.groupedCard
  const fg = off ? theme.tertiary : variant === 'prominent' ? theme.prominentForeground : variant === 'danger' ? theme.dangerForeground : theme.foreground
  const disabled = props.disabled === true || props.busy === true
  return (
    <Pressable
      onPress={props.onPress}
      disabled={disabled}
      feedback="spring"
      layout={{ height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: rem(1.25) }}
      style={{ background: bg, cornerRadius: 25, opacity: props.busy === true ? 0.6 : 1 }}
    >
      {props.icon === undefined ? null : <Icon name={props.icon} size={18} color={fg} />}
      <Text fontSize={TEXT.body} fontWeight="semibold" color={fg} numberOfLines={1} iosRenderer="core-text">
        {props.busy === true ? `${props.title}…` : props.title}
      </Text>
    </Pressable>
  )
}

/** A centered empty, loading or error state, with an optional action. */
export function Notice(props: {
  readonly icon?: IconName
  readonly title: string
  readonly message?: string
  readonly tone?: 'muted' | 'danger'
  readonly action?: { readonly title: string; readonly onPress: () => void }
}) {
  const theme = useTheme()
  const tint = props.tone === 'danger' ? theme.dangerForeground : theme.iconMuted
  return (
    <View layout={{ alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 32 }}>
      {props.icon === undefined ? null : <Icon name={props.icon} size={28} color={tint} />}
      <Text fontSize={TEXT.headline} fontWeight="semibold" color={theme.foreground} textAlign="center">
        {props.title}
      </Text>
      {props.message === undefined ? null : (
        <Text fontSize={TEXT.footnote} color={theme.muted} textAlign="center">
          {props.message}
        </Text>
      )}
      {props.action === undefined ? null : (
        <View layout={{ marginTop: 8, minWidth: 160 }}>
          <Button title={props.action.title} variant="plain" onPress={props.action.onPress} />
        </View>
      )}
    </View>
  )
}

/** An inline banner on top of a list, e.g. "Showing cached tables, offline". */
export function Banner(props: { readonly text: string; readonly tone?: 'warning' | 'danger'; readonly onPress?: () => void; readonly actionTitle?: string }) {
  const theme = useTheme()
  const bg = props.tone === 'danger' ? theme.danger : theme.warning
  const fg = props.tone === 'danger' ? theme.dangerForeground : theme.warningForeground
  const body = (
    <>
      <Icon name="circle-alert" size={17} color={fg} />
      <Text fontSize={TEXT.footnote} color={fg} layout={{ flex: 1 }}>
        {props.text}
      </Text>
      {props.actionTitle === undefined ? null : (
        <Text fontSize={TEXT.footnote} fontWeight="semibold" color={fg} numberOfLines={1} iosRenderer="core-text">
          {props.actionTitle}
        </Text>
      )}
    </>
  )
  const layout = { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: rem(1) } as const
  const style = { background: bg, cornerRadius: 18 }
  return props.onPress === undefined ? (
    <View layout={layout} style={style}>
      {body}
    </View>
  ) : (
    <Pressable onPress={props.onPress} layout={layout} style={style}>
      {body}
    </Pressable>
  )
}
