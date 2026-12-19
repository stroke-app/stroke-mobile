import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Clipboard'

@iOS({ language: 'swift', implementation: { className: 'HybridClipboard' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridClipboard' } })
export declare class Clipboard extends HybridObject {
  static setString(text: string): void
  /**
   * The copied text, or '' when there is none. Read on the main thread: iOS
   * shows its paste prompt there, and a synchronous read from the JS thread
   * waited on it forever.
   */
  static getString(): Promise<string>
}
