internal import NitroModules
internal import UIKit

final class HybridClipboard: HybridClipboardSpec {
  static func setString(text: String) throws {
    UIPasteboard.general.string = text
  }
}
