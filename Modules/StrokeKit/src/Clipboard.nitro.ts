import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Clipboard'

@iOS({ language: 'swift', implementation: { className: 'HybridClipboard' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridClipboard' } })
export declare class Clipboard extends HybridObject {
  static setString(text: string): void
}
