import { Children, Fragment, memo, type ReactNode } from 'react'
import { Platform } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'

import { Icon, type IconName } from './Icon'
import { Pressable } from './Pressable'
import { useTheme } from './theme'
import { rem, TEXT } from './typography'

const ROW_LAYOUT = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: rem(0.75),
  minHeight: rem(3.5),
  paddingLeft: rem(1),
  paddingRight: rem(1),
  paddingTop: rem(0.75),
  paddingBottom: rem(0.75),
} as const
const TITLE_COLUMN = { flex: 1, gap: 3 } as const
const FLEX_ONE = { flex: 1 } as const
const DETAIL = { maxWidth: '45%', flexShrink: 1 } as const
const CARD_RADIUS = Platform.OS === 'android' ? 28 : 24

/** An inset grouped card under a footnote title, like T3 Code mobile's list sections. */
export function GroupedSection(props: { readonly title?: string; readonly footer?: string; readonly children: ReactNode }) {
  const theme = useTheme()
  const rows = Children.toArray(props.children).filter(Boolean)
  return (
    <View layout={{ gap: rem(0.5) }}>
      {props.title === undefined ? null : (
        <Text fontSize={TEXT.footnote} fontWeight="medium" color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={{ paddingLeft: Platform.OS === 'android' ? 16 : rem(0.5) }}>
          {props.title}
        </Text>
      )}
      <View layout={{ overflow: 'hidden' }} style={{ background: theme.groupedCard, cornerRadius: CARD_RADIUS }}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i === 0 ? null : <View layout={{ height: 1, marginLeft: rem(1) }} style={{ background: theme.separator }} />}
            {row}
          </Fragment>
        ))}
      </View>
      {props.footer === undefined ? null : (
        <Text fontSize={TEXT.footnote} color={theme.muted} layout={{ paddingLeft: rem(1), paddingRight: rem(1) }}>
          {props.footer}
        </Text>
      )}
    </View>
  )
}

export const GroupedRow = memo(function GroupedRow(props: {
  readonly icon?: IconName
  readonly iconColor?: string
  readonly title: string
  readonly subtitle?: string
  readonly detail?: string
  /** Detail text in the mono data style (counts, values). */
  readonly detailMono?: boolean
  readonly chevron?: boolean
  readonly tint?: string
  readonly accessory?: ReactNode
  readonly disabled?: boolean
  readonly onPress?: () => void
}) {
  const theme = useTheme()
  const disabled = props.disabled === true
  const tint = disabled ? theme.tertiary : props.tint
  const content = (
    <>
      {props.icon === undefined ? null : <Icon name={props.icon} size={20} color={disabled ? theme.tertiary : (props.iconColor ?? tint ?? theme.icon)} />}
      {props.subtitle === undefined ? (
        <Text fontSize={TEXT.body} color={tint ?? theme.foreground} numberOfLines={1} iosRenderer="core-text" layout={FLEX_ONE}>
          {props.title}
        </Text>
      ) : (
        <View layout={TITLE_COLUMN}>
          <Text fontSize={TEXT.body} color={tint ?? theme.foreground} numberOfLines={1} iosRenderer="core-text">
            {props.title}
          </Text>
          <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
            {props.subtitle}
          </Text>
        </View>
      )}
      {props.detail === undefined ? null : (
        <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text" layout={DETAIL}>
          {props.detail}
        </Text>
      )}
      {props.accessory}
      {props.chevron === true ? <Icon name="chevron-right" size={16} color={theme.chevron} /> : null}
    </>
  )
  return props.onPress === undefined || disabled ? (
    <View layout={ROW_LAYOUT}>{content}</View>
  ) : (
    <Pressable onPress={props.onPress} layout={ROW_LAYOUT}>
      {content}
    </Pressable>
  )
})

/** A tab root's large title, with an optional trailing button (T3 Code mobile hides the native bar there). */
export function LargeTitle(props: { readonly title: string; readonly subtitle?: string; readonly topInset: number; readonly trailing?: ReactNode }) {
  const theme = useTheme()
  return (
    <View layout={{ paddingTop: props.topInset + 12, paddingLeft: 20, paddingRight: 12, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View layout={{ flex: 1, gap: 2 }}>
        <Text fontSize={TEXT.largeTitle} fontWeight="bold" color={theme.foreground} numberOfLines={1} iosRenderer="core-text">
          {props.title}
        </Text>
        {props.subtitle === undefined ? null : (
          <Text fontSize={TEXT.footnote} color={theme.muted} numberOfLines={1} iosRenderer="core-text">
            {props.subtitle}
          </Text>
        )}
      </View>
      {props.trailing}
    </View>
  )
}

/** A round icon button for a title bar: 44 pt, the smallest comfortable tap. */
export function IconButton(props: { readonly icon: IconName; readonly onPress: () => void; readonly label?: string; readonly disabled?: boolean }) {
  const theme = useTheme()
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      feedback="spring"
      layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      style={{ background: theme.groupedCard, cornerRadius: 22, opacity: props.disabled === true ? 0.5 : 1 }}
    >
      <Icon name={props.icon} size={19} color={theme.icon} />
    </Pressable>
  )
}
