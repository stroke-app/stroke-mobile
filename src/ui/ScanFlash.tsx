import { useEffect, useRef } from 'react'
import { View, type ViewRef } from 'nitro-ui-renderer'

import { Icon } from './Icon'
import { useTheme } from './theme'

/**
 * The impact frame after a good scan: a check mark that pops in over the
 * screen and holds still for the hitstop. Absolutely placed by the screen.
 */
export function ScanFlash(props: { readonly visible: boolean }) {
  const theme = useTheme()
  const badge = useRef<ViewRef | null>(null)
  useEffect(() => {
    const v = badge.current
    if (!props.visible || v === null) return
    v.setScale(0.6, 0.6, 1)
    v.opacity = 0
    v.animateSpring(0.3, 0.5, () => {
      v.setScale(1, 1, 1)
      v.opacity = 1
    }).startAnimation()
  }, [props.visible])
  if (!props.visible) return null
  return (
    <View layout={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }} style={{ background: 'rgba(0, 0, 0, 0.25)' }}>
      <View
        ref={badge}
        layout={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}
        style={{ background: theme.groupedCard, cornerRadius: 28, cornerCurve: 'continuous' }}
      >
        <Icon name="circle-check" size={48} color={theme.online} />
      </View>
    </View>
  )
}
