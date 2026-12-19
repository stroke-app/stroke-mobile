internal import UIKit

extension UITextView {
  /// Applies the traits once; return keeps inserting a newline, so SQL never runs from the keyboard.
  func apply(_ traits: InputTraits) {
    let correction: UITextAutocorrectionType = traits.autocorrect ? .default : .no
    let font = traits.monospace ? UIFont.monospacedSystemFont(ofSize: 15, weight: .regular) : UIFont.systemFont(ofSize: 17)
    guard autocorrectionType != correction || self.font != font else { return }
    autocorrectionType = correction
    autocapitalizationType = traits.autocorrect ? .sentences : .none
    spellCheckingType = traits.autocorrect ? .default : .no
    smartQuotesType = traits.autocorrect ? .default : .no
    smartDashesType = traits.autocorrect ? .default : .no
    smartInsertDeleteType = traits.autocorrect ? .default : .no
    self.font = font
    reloadInputViews()
  }
}
