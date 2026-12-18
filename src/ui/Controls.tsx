import { type Ref } from 'react'
import { Text, TextInput, View, type TextInputEdit, type TextInputRef } from 'nitro-ui-renderer'

import { Icon, type IconName } from './Icon'
import { Pressable } from './Pressable'
import { useTheme } from './theme'
import { rem, TEXT } from './typography'

/** A labelled single-line field on a grouped card. */
export function Field(props: {
  readonly label: string
  readonly placeholder?: string
  readonly defaultValue?: string
  readonly onChange: (text: string) => void
  readonly transform?: (edit: TextInputEdit) => string
  readonly inputRef?: Ref<TextInputRef>
}) {
  const theme = useTheme()
  return (
    <View layout={{ gap: rem(0.4) }}>
      <Text fontSize={TEXT.footnote} fontWeight="medium" color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ paddingLeft: rem(0.5) }}>
        {props.label}
      </Text>
      <TextInput
        ref={props.inputRef}
        placeholder={props.placeholder}
        defaultValue={props.defaultValue}
        onTextChanged={(c) => props.onChange(c.text)}
        onBeforeTextChange={props.transform}
        layout={{ height: 50, paddingHorizontal: rem(1), borderWidth: 1 }}
        style={{ background: theme.input, borderColor: theme.inputBorder, cornerRadius: 16 }}
      />
    </View>
  )
}

/** The search pill under a large title. */
export function SearchField(props: { readonly placeholder: string; readonly onChange: (text: string) => void; readonly defaultValue?: string }) {
  const theme = useTheme()
  return (
    <View
      layout={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingLeft: 12, paddingRight: 8 }}
      style={{ background: theme.groupedCard, cornerRadius: 20 }}
    >
      <Icon name="search" size={17} color={theme.iconMuted} />
      <TextInput
        placeholder={props.placeholder}
        defaultValue={props.defaultValue}
        onTextChanged={(c) => props.onChange(c.text)}
        layout={{ flex: 1, height: 40 }}
      />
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
  const bg = variant === 'prominent' ? theme.prominent : variant === 'danger' ? theme.danger : theme.groupedCard
  const fg = variant === 'prominent' ? theme.prominentForeground : variant === 'danger' ? theme.dangerForeground : theme.foreground
  const disabled = props.disabled === true || props.busy === true
  return (
    <Pressable
      onPress={props.onPress}
      disabled={disabled}
      layout={{ height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: rem(1.25) }}
      style={{ background: bg, cornerRadius: 25, opacity: disabled ? 0.5 : 1 }}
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
