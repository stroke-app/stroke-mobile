import { type ReactNode, useLayoutEffect, useMemo, useRef } from 'react'
import { Platform } from 'nitro-ui-core'
import {
  AnimationCurve,
  GestureRecognizerState,
  LongPressGestureRecognizer,
  TapGestureRecognizer,
  View,
  type ViewProps,
} from 'nitro-ui-renderer'

// Long enough that a scroll moves past the press slop first, so flicks never highlight a row.
const PRESS_START_SECONDS = 0.06

/**
 * A view that calls `onPress` on tap and dims while a finger rests on it, like
 * T3 Code mobile's rows. One recognizer pair per view, created once; handlers
 * are read from a ref so a parent render never rebuilds them.
 */
export function Pressable(
  props: Omit<ViewProps, 'gestureRecognizers'> & {
    readonly onPress: () => void
    readonly disabled?: boolean
    /** Dim the content while pressed. Rows on a card use a fill instead. */
    readonly feedback?: 'dim' | 'none'
    readonly children?: ReactNode
  },
) {
  const { onPress, disabled, feedback, ...viewProps } = props
  const enabled = disabled !== true
  const handlers = useRef({ onPress, enabled })
  useLayoutEffect(() => {
    handlers.current = { onPress, enabled }
  })
  const dims = feedback !== 'none'
  const gestureRecognizers = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.isEnabled = Platform.OS !== 'android' || enabled
    tap.onTap = () => {
      if (handlers.current.enabled) handlers.current.onPress()
    }
    if (!dims) return [tap]
    const hold = new LongPressGestureRecognizer()
    hold.minimumPressDuration = PRESS_START_SECONDS
    hold.onLongPress = (recognizer, view) => {
      const state = recognizer.state
      if (state === GestureRecognizerState.Began) {
        if (!handlers.current.enabled) return
        view.animate(0.08, AnimationCurve.EaseOut, () => { view.opacity = 0.55 }).startAnimation()
        return
      }
      if (state === GestureRecognizerState.Ended && handlers.current.enabled) handlers.current.onPress()
      if (state === GestureRecognizerState.Ended || state === GestureRecognizerState.Cancelled || state === GestureRecognizerState.Failed) {
        view.animate(0.18, AnimationCurve.EaseOut, () => { view.opacity = 1 }).startAnimation()
      }
    }
    return [tap, hold]
  }, [enabled, dims])
  return <View {...viewProps} gestureRecognizers={gestureRecognizers} />
}
