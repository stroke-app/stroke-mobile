internal import NitroModules
internal import UIKit

final class HybridHaptics: HybridHapticsSpec {
  static func impact() throws {
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
  }

  static func success() throws {
    UINotificationFeedbackGenerator().notificationOccurred(.success)
  }
}
