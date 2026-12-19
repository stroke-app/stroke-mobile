/** Stops a listener. Calling it twice is harmless. */
export interface Subscription {
  remove: () => void
}
