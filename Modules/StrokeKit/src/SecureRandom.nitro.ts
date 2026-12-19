import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/SecureRandom'

/** The platform's cryptographic random generator. Hermes has no crypto.getRandomValues. */
@iOS({ language: 'swift', implementation: { className: 'HybridSecureRandom' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridSecureRandom' } })
export declare class SecureRandom extends HybridObject {
  /** `count` random bytes (SecRandomCopyBytes on iOS, SecureRandom on Android). */
  static bytes(count: number): ArrayBuffer
}
