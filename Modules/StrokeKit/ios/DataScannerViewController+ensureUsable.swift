internal import Foundation
internal import NitroModules
internal import VisionKit

extension DataScannerViewController {
  /// Throws a plain reason when this iPhone can't scan: an older device, or
  /// camera access turned off for Stroke in Settings.
  @MainActor
  static func ensureUsable() throws {
    guard isSupported else {
      throw RuntimeError("This iPhone can't scan codes. Copy the link and use Paste a link instead.")
    }
    guard isAvailable else {
      throw RuntimeError("Stroke can't use the camera. Turn it on in Settings, Stroke, Camera.")
    }
  }
}
