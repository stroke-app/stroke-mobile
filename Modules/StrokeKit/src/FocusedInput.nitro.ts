import { Android, iOS, type HybridObject } from 'nitro-core'
import type { InputTraits } from './InputTraits'
import type { Subscription } from './Subscription'

export * from '#nitro/FocusedInput'

/**
 * The text field that has the keyboard. NitroUI's TextInput has no props for
 * these, so the app applies them when its field gains focus. Applying the
 * same traits again does nothing, so it is safe to call on every caret move.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridFocusedInput' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridFocusedInput' } })
export declare class FocusedInput extends HybridObject {
  /** False when no text field is focused. */
  static configure(traits: InputTraits): boolean
  /** Return was pressed in a focused single-line field. */
  static addOnSubmitListener(listener: () => void): Subscription
}
