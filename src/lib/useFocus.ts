import { useEffect, useRef } from 'react'
import { useNavigation } from 'nitro-ui-navigation'

/** A focus right after the mount run is the same visit, whether or not its event reached us. */
const SAME_VISIT_MS = 600

/** Run `effect` when the screen mounts and each time it comes back into view. */
export function useFocus(effect: () => void | Promise<void>): void {
  const navigation = useNavigation()
  const latest = useRef(effect)
  latest.current = effect
  useEffect(() => {
    let last = performance.now()
    void latest.current()
    return navigation.addListener('focus', () => {
      const now = performance.now()
      if (now - last < SAME_VISIT_MS) return
      last = now
      void latest.current()
    })
  }, [navigation])
}
