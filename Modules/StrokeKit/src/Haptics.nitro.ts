import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Haptics'

/** Short taps of the Taptic Engine or the vibrator. No-ops where the device has none. */
@iOS({ language: 'swift', implementation: { className: 'HybridHaptics' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridHaptics' } })
export declare class Haptics extends HybridObject {
  /** A light tap, for a press that did something. */
  static impact(): void
  /** A success pattern, for a finished scan or sign-in. */
  static success(): void
}
