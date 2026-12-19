internal import Foundation
internal import NitroModules

final class HybridAppLifecycle: HybridAppLifecycleSpec {
  static var isActive: Bool {
    AppLifecycleObserver.shared.isActive
  }

  static func addListener(listener: any Callback<(Bool), Void>) throws -> Subscription {
    let id = AppLifecycleObserver.shared.add(listener)
    return Subscription(remove: .native { AppLifecycleObserver.shared.remove(id) })
  }
}
