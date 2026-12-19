import { Android, iOS, type HybridObject } from 'nitro-core'
import type { Subscription } from './Subscription'

export * from '#nitro/AppLifecycle'

/** Whether the app is in the foreground, so network work can pause in the background. */
@iOS({ language: 'swift', implementation: { className: 'HybridAppLifecycle' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridAppLifecycle' } })
export declare class AppLifecycle extends HybridObject {
  static readonly isActive: boolean
  /** Called with true on entering the foreground and false on leaving it. */
  static addListener(listener: (active: boolean) => void): Subscription
}
