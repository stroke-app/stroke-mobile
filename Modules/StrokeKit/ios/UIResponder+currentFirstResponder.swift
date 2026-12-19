internal import UIKit

extension UIResponder {
  private static weak var found: UIResponder?

  /// The view with the keyboard: an action sent to nil goes to the first responder.
  static var currentFirstResponder: UIResponder? {
    found = nil
    UIApplication.shared.sendAction(#selector(captureFirstResponder), to: nil, from: nil, for: nil)
    return found
  }

  @objc private func captureFirstResponder() {
    UIResponder.found = self
  }
}
