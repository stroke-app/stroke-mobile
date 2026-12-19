/** Why a call failed, in words the screen can show as they are. */
export class ApiError extends Error {
  /** HTTP status; 0 when stroke.click couldn't be reached, -1 when cancelled. */
  readonly status: number
  readonly code: string | null
  constructor(message: string, status: number, code: string | null = null) {
    super(message)
    this.status = status
    this.code = code
  }
  /** The relay has no host in the room: the computer is off or Stroke is closed. */
  get asleep(): boolean {
    return this.code === 'asleep'
  }
  /** No network, or stroke.click didn't answer. */
  get unreachable(): boolean {
    return this.status === 0
  }
  /** The account token is gone (signed out elsewhere, or this phone removed). */
  get signedOut(): boolean {
    return this.status === 401 && this.code === 'unauthorized'
  }
  get retryable(): boolean {
    return this.status === 0 || this.status >= 500 || this.asleep
  }
}

export function asApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : String(e), 0)
}
