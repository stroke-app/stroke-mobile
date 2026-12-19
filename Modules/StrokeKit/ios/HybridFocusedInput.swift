internal import Foundation
internal import NitroModules
internal import UIKit

final class HybridFocusedInput: HybridFocusedInputSpec {
  static func configure(traits: InputTraits) throws -> Bool {
    guard let field = UIResponder.currentFirstResponder else { return false }
    if let textField = field as? UITextField {
      textField.apply(traits)
      return true
    }
    if let textView = field as? UITextView {
      textView.apply(traits)
      return true
    }
    return false
  }

  static func addOnSubmitListener(listener: any Callback<(), Void>) throws -> Subscription {
    let id = SubmitListeners.shared.add(listener)
    return Subscription(remove: .native { SubmitListeners.shared.remove(id) })
  }
}
