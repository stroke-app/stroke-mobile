import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/QrScanner'

/**
 * A full-screen QR code scanner. iOS uses VisionKit's DataScannerViewController
 * and asks for the camera the first time; Android uses Google's code scanner,
 * which runs in Google Play services and needs no camera permission.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridQrScanner' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridQrScanner' } })
export declare class QrScanner extends HybridObject {
  /** Shows the scanner. Resolves with the first QR code's text, or '' when closed without one. */
  static scan(): Promise<string>
}
