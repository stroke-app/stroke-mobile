import { type ReactNode, useLayoutEffect, useMemo, useRef } from 'react'
import { Platform } from 'nitro-ui-core'
import { useNavigation } from 'nitro-ui-navigation'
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
/** A stack push or pop runs about this long; presses inside it wait for the end. */
const TRANSITION_MS = 350
/** A list cell rebound to another item this recently still answers for the old one. */
const COYOTE_MS = 120

// ── Presses during a transition ─────────────────────────────────────────────
//
// A second tap while a screen slides in is the usual double push. A tap on the
// screen that is leaving is dropped; a tap on the arriving one is kept (one
// slot, the latest wins) and runs once the slide ends.

let transitionEnd = 0
let buffered: (() => void) | null = null
let bufferTimer: ReturnType<typeof setTimeout> | undefined

/** The navigation state changed: a push, pop or sheet is animating now. */
export function markTransition(): void {
  transitionEnd = performance.now() + TRANSITION_MS
}

function firePress(run: () => void, focused: () => boolean): void {
  if (!focused()) return
  const wait = transitionEnd - performance.now()
  if (wait <= 0) {
    run()
    return
  }
  buffered = run
  clearTimeout(bufferTimer)
  bufferTimer = setTimeout(() => {
    const next = buffered
    buffered = null
    if (next !== null && focused()) next()
  }, wait)
}

function useScreenFocus(): () => boolean {
  let navigation: { isFocused: () => boolean } | null = null
  try {
    navigation = useNavigation()
  } catch {
    // Outside a screen (an overlay): always live.
  }
  const ref = useRef(navigation)
  ref.current = navigation
  return useMemo(() => () => ref.current === null || ref.current.isFocused(), [])
}

type Feedback = 'dim' | 'spring' | 'none'

function pressIn(view: Parameters<NonNullable<LongPressGestureRecognizer['onLongPress']>>[1], feedback: Feedback) {
  if (feedback === 'spring') {
    // Anticipation: a quick squash as the finger lands.
    view.animate(0.1, AnimationCurve.EaseOut, () => {
      view.setScale(0.96, 0.96, 1)
      view.opacity = 0.85
    }).startAnimation()
  } else {
    view.animate(0.08, AnimationCurve.EaseOut, () => { view.opacity = 0.55 }).startAnimation()
  }
}

function pressOut(view: Parameters<NonNullable<LongPressGestureRecognizer['onLongPress']>>[1], feedback: Feedback) {
  if (feedback === 'spring') {
    // Follow-through: springs back a touch past rest.
    view.animateSpring(0.4, 0.55, () => {
      view.setScale(1, 1, 1)
      view.opacity = 1
    }).startAnimation()
  } else {
    view.animate(0.18, AnimationCurve.EaseOut, () => { view.opacity = 1 }).startAnimation()
  }
}

/**
 * A view that calls `onPress` on tap, with press feedback: `dim` for rows,
 * `spring` (squash on press, spring back on release) for buttons and cards.
 * One recognizer pair per view, created once; handlers are read from a ref so
 * a parent render never rebuilds them.
 *
 * `pressKey` names what a list cell shows. When a recycled cell is rebound to
 * another item, a tap in the next 120 ms still opens the item it started on.
 */
export function Pressable(
  props: Omit<ViewProps, 'gestureRecognizers'> & {
    readonly onPress: () => void
    readonly disabled?: boolean
    readonly feedback?: Feedback
    readonly pressKey?: string | number
    readonly children?: ReactNode
  },
) {
  const { onPress, disabled, feedback, pressKey, ...viewProps } = props
  const enabled = disabled !== true
  const focused = useScreenFocus()
  const handlers = useRef({ onPress, enabled, key: pressKey, previous: onPress, rebound: 0 })
  useLayoutEffect(() => {
    const h = handlers.current
    if (h.key !== pressKey) {
      h.previous = h.onPress
      h.rebound = performance.now()
    }
    h.onPress = onPress
    h.enabled = enabled
    h.key = pressKey
  })
  const mode: Feedback = feedback ?? 'dim'
  const gestureRecognizers = useMemo(() => {
    const press = () => {
      const h = handlers.current
      if (!h.enabled) return
      const run = performance.now() - h.rebound < COYOTE_MS ? h.previous : h.onPress
      firePress(run, focused)
    }
    const tap = new TapGestureRecognizer()
    tap.isEnabled = Platform.OS !== 'android' || enabled
    tap.onTap = press
    if (mode === 'none') return [tap]
    const hold = new LongPressGestureRecognizer()
    hold.minimumPressDuration = PRESS_START_SECONDS
    hold.onLongPress = (recognizer, view) => {
      const state = recognizer.state
      if (state === GestureRecognizerState.Began) {
        if (handlers.current.enabled) pressIn(view, mode)
        return
      }
      if (state === GestureRecognizerState.Ended) press()
      if (state === GestureRecognizerState.Ended || state === GestureRecognizerState.Cancelled || state === GestureRecognizerState.Failed) {
        pressOut(view, mode)
      }
    }
    return [tap, hold]
  }, [enabled, mode, focused])
  return <View {...viewProps} gestureRecognizers={gestureRecognizers} />
}
