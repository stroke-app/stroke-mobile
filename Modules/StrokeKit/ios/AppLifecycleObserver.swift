internal import Foundation
internal import NitroModules
internal import UIKit

/// Foreground and background, from UIApplication's notifications, on the main thread.
final class AppLifecycleObserver {
  static let shared = AppLifecycleObserver()
  private(set) var isActive = true
  private var listeners: [UUID: any Callback<(Bool), Void>] = [:]

  private init() {
    let center = NotificationCenter.default
    center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.set(true) }
    center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.set(false) }
  }

  func add(_ listener: any Callback<(Bool), Void>) -> UUID {
    let id = UUID()
    listeners[id] = listener
    return id
  }

  func remove(_ id: UUID) {
    listeners.removeValue(forKey: id)
  }

  private func set(_ active: Bool) {
    guard active != isActive else { return }
    isActive = active
    for listener in Array(listeners.values) {
      try? listener.callSync(active)
    }
  }
}
