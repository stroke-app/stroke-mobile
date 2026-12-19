internal import Foundation
internal import NitroModules
internal import UIKit

final class HybridClipboard: HybridClipboardSpec {
  static func setString(text: String) throws {
    UIPasteboard.general.string = text
  }

  static func getString() throws -> any Promise<String> {
    let promise: any Promise<String> = .pending()
    DispatchQueue.main.async {
      promise.resolve(result: UIPasteboard.general.string ?? "")
    }
    return promise
  }
}
