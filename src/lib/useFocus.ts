import { useEffect, useRef } from 'react'
import { useNavigation } from 'nitro-ui-navigation'

import { onAppActiveChange } from '../api/lifecycle'

/** A focus right after the mount run is the same visit, whether or not its event reached us. */
const SAME_VISIT_MS = 600

/**
 * Run `effect` when the screen mounts, each time it comes back into view, and
 * when the app returns to the foreground with this screen on top.
 */
export function useFocus(effect: () => void | Promise<void>): void {
  const navigation = useNavigation()
  const latest = useRef(effect)
  latest.current = effect
  useEffect(() => {
    let last = performance.now()
    const run = () => {
      const now = performance.now()
      if (now - last < SAME_VISIT_MS) return
      last = now
      void latest.current()
    }
    void latest.current()
    const offFocus = navigation.addListener('focus', run)
    const offActive = onAppActiveChange((active) => {
      if (active && navigation.isFocused()) run()
    })
    return () => {
      offFocus()
      offActive()
    }
  }, [navigation])
}
