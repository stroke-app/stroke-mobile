/** How the focused text field behaves. */
export interface InputTraits {
  /** Hide the text (passwords). */
  secure: boolean
  /** Autocorrect, autocapitalize, smart quotes and suggestions. Off for SQL and passphrases. */
  autocorrect: boolean
  /** A monospaced font, for code. */
  monospace: boolean
}
