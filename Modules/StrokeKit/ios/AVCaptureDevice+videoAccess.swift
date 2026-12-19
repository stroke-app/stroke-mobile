internal import AVFoundation
internal import Foundation

extension AVCaptureDevice {
  /// Camera access for the scanner: asks the first time, then answers on the
  /// main queue with whether Stroke may use the camera.
  static func videoAccess(_ done: @escaping @MainActor (Bool) -> Void) {
    switch authorizationStatus(for: .video) {
    case .authorized:
      DispatchQueue.main.async { done(true) }
    case .notDetermined:
      requestAccess(for: .video) { granted in DispatchQueue.main.async { done(granted) } }
    default:
      DispatchQueue.main.async { done(false) }
    }
  }
}
