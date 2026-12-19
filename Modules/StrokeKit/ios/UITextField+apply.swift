internal import UIKit

extension UITextField {
  /// Applies the traits once; the same traits again leave the keyboard alone.
  func apply(_ traits: InputTraits) {
    let correction: UITextAutocorrectionType = traits.autocorrect ? .default : .no
    let font = traits.monospace ? UIFont.monospacedSystemFont(ofSize: 16, weight: .regular) : UIFont.systemFont(ofSize: 17)
    guard isSecureTextEntry != traits.secure || autocorrectionType != correction || self.font != font else { return }
    isSecureTextEntry = traits.secure
    autocorrectionType = correction
    autocapitalizationType = traits.autocorrect ? .sentences : .none
    spellCheckingType = traits.autocorrect ? .default : .no
    smartQuotesType = traits.autocorrect ? .default : .no
    smartDashesType = traits.autocorrect ? .default : .no
    returnKeyType = .go
    self.font = font
    removeTarget(SubmitListeners.shared, action: #selector(SubmitListeners.returnPressed), for: .editingDidEndOnExit)
    addTarget(SubmitListeners.shared, action: #selector(SubmitListeners.returnPressed), for: .editingDidEndOnExit)
    reloadInputViews()
  }
}
