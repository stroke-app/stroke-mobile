internal import UIKit

extension UIApplication {
  /// The view controller on top of the key window, to present over.
  @MainActor
  var topViewController: UIViewController? {
    let window = connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
      .first { $0.isKeyWindow }
    var top = window?.rootViewController
    while let next = top?.presentedViewController { top = next }
    return top
  }
}
