import { memo } from 'react'
import { Image, type ColorValue } from 'nitro-ui-renderer'

import arrowDown from '../assets/icons/arrow-down.svg'
import arrowUp from '../assets/icons/arrow-up.svg'
import arrowUpDown from '../assets/icons/arrow-up-down.svg'
import check from '../assets/icons/check.svg'
import chevronDown from '../assets/icons/chevron-down.svg'
import chevronRight from '../assets/icons/chevron-right.svg'
import circleAlert from '../assets/icons/circle-alert.svg'
import database from '../assets/icons/database.svg'
import eye from '../assets/icons/eye.svg'
import fileText from '../assets/icons/file-text.svg'
import hash from '../assets/icons/hash.svg'
import keyRound from '../assets/icons/key-round.svg'
import laptop from '../assets/icons/laptop.svg'
import layers from '../assets/icons/layers.svg'
import logOut from '../assets/icons/log-out.svg'
import refreshCw from '../assets/icons/refresh-cw.svg'
import search from '../assets/icons/search.svg'
import server from '../assets/icons/server.svg'
import settings from '../assets/icons/settings.svg'
import smartphone from '../assets/icons/smartphone.svg'
import table2 from '../assets/icons/table-2.svg'
import unplug from '../assets/icons/unplug.svg'
import wifiOff from '../assets/icons/wifi-off.svg'
import lockKeyhole from '../assets/icons/lock-keyhole.svg'
import logIn from '../assets/icons/log-in.svg'
import play from '../assets/icons/play.svg'
import scanLine from '../assets/icons/scan-line.svg'
import squareTerminal from '../assets/icons/square-terminal.svg'
import trash2 from '../assets/icons/trash-2.svg'
import userRound from '../assets/icons/user-round.svg'
import x from '../assets/icons/x.svg'
import eyeOff from '../assets/icons/eye-off.svg'
import copy from '../assets/icons/copy.svg'
import history from '../assets/icons/history.svg'
import circleCheck from '../assets/icons/circle-check.svg'
import clipboardPaste from '../assets/icons/clipboard-paste.svg'

const ICONS = {
  'arrow-down': arrowDown,
  'arrow-up': arrowUp,
  'arrow-up-down': arrowUpDown,
  check,
  'chevron-down': chevronDown,
  'chevron-right': chevronRight,
  'circle-alert': circleAlert,
  database,
  eye,
  'file-text': fileText,
  hash,
  'key-round': keyRound,
  laptop,
  layers,
  'log-out': logOut,
  'refresh-cw': refreshCw,
  search,
  server,
  settings,
  smartphone,
  'table-2': table2,
  unplug,
  'wifi-off': wifiOff,
  'lock-keyhole': lockKeyhole,
  'log-in': logIn,
  play,
  'scan-line': scanLine,
  'square-terminal': squareTerminal,
  'trash-2': trash2,
  'user-round': userRound,
  x,
  'eye-off': eyeOff,
  copy,
  history,
  'circle-check': circleCheck,
  'clipboard-paste': clipboardPaste,
} as const

export type IconName = keyof typeof ICONS

// Layout and style objects are cached so a recycled row rebinding an icon
// hands the native view the same objects and skips the prop diff work.
const layouts = new Map<number, { width: number; height: number }>()
const styles = new Map<string, { tintColor: ColorValue }>()

function layoutFor(size: number) {
  let l = layouts.get(size)
  if (l === undefined) layouts.set(size, (l = { width: size, height: size }))
  return l
}

function styleFor(color: string) {
  let s = styles.get(color)
  if (s === undefined) styles.set(color, (s = { tintColor: color }))
  return s
}

/** A Lucide glyph, tinted. Lucide is the set Stroke's desktop app uses. */
export const Icon = memo(function Icon(props: { readonly name: IconName; readonly size?: number; readonly color: string }) {
  return (
    <Image
      image={ICONS[props.name]}
      resizeMode="contain"
      layout={layoutFor(props.size ?? 18)}
      style={styleFor(props.color)}
    />
  )
})
