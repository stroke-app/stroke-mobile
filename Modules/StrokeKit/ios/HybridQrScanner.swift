internal import AVFoundation
internal import Foundation
internal import NitroModules

final class HybridQrScanner: HybridQrScannerSpec {
  static func scan() throws -> any Promise<String> {
    let promise: any Promise<String> = .pending()
    AVCaptureDevice.videoAccess { granted in
      guard granted else {
        promise.reject(error: RuntimeError("Stroke can't use the camera. Turn it on in Settings, Stroke, Camera."))
        return
      }
      do {
        try QrScanSession.start { promise.resolve(result: $0) }
      } catch {
        promise.reject(error: error)
      }
    }
    return promise
  }
}
