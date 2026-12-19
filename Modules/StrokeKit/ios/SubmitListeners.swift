internal import Foundation
internal import NitroModules
internal import UIKit

/// Return in a configured single-line field. UITextField's .editingDidEndOnExit
/// is a control event, so it works beside the renderer's own delegate.
final class SubmitListeners: NSObject {
  static let shared = SubmitListeners()
  private var listeners: [UUID: any Callback<(), Void>] = [:]

  func add(_ listener: any Callback<(), Void>) -> UUID {
    let id = UUID()
    listeners[id] = listener
    return id
  }

  func remove(_ id: UUID) {
    listeners.removeValue(forKey: id)
  }

  @objc func returnPressed() {
    for listener in Array(listeners.values) {
      try? listener.callSync()
    }
  }
}
