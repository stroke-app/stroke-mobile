internal import Foundation
internal import NitroModules
internal import UIKit
internal import Vision
internal import VisionKit

/// One scan: a DataScannerViewController in a navigation controller with a
/// Cancel button, presented over the app. Finishes once, with the first QR
/// code's text or "" when closed. Runs on the main thread.
@MainActor
final class QrScanSession: NSObject, DataScannerViewControllerDelegate {
  private static var current: QrScanSession?
  private let finish: (String) -> Void
  private weak var navigation: UINavigationController?
  private var done = false

  private init(finish: @escaping (String) -> Void) {
    self.finish = finish
  }

  static func start(finish: @escaping (String) -> Void) throws {
    guard current == nil else { throw RuntimeError("The scanner is already open.") }
    try DataScannerViewController.ensureUsable()
    guard let presenter = UIApplication.shared.topViewController else {
      throw RuntimeError("Stroke isn't on screen, so the scanner can't open.")
    }
    let session = QrScanSession(finish: finish)
    let scanner = DataScannerViewController(
      recognizedDataTypes: [.barcode(symbologies: [.qr])],
      qualityLevel: .balanced,
      isHighlightingEnabled: true
    )
    scanner.delegate = session
    scanner.title = "Scan a Stroke code"
    scanner.navigationItem.leftBarButtonItem = UIBarButtonItem(
      systemItem: .cancel,
      primaryAction: UIAction { [weak session] _ in session?.end("") }
    )
    let navigation = UINavigationController(rootViewController: scanner)
    navigation.modalPresentationStyle = .fullScreen
    session.navigation = navigation
    current = session
    presenter.present(navigation, animated: true) {
      do {
        try scanner.startScanning()
      } catch {
        session.end("")
      }
    }
  }

  func dataScanner(_ scanner: DataScannerViewController, didAdd items: [RecognizedItem], allItems: [RecognizedItem]) {
    for item in items {
      if case .barcode(let code) = item, let text = code.payloadStringValue, !text.isEmpty {
        end(text)
        return
      }
    }
  }

  func dataScanner(_ scanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {
    end("")
  }

  private func end(_ text: String) {
    guard !done else { return }
    done = true
    (navigation?.viewControllers.first as? DataScannerViewController)?.stopScanning()
    navigation?.dismiss(animated: true)
    QrScanSession.current = nil
    finish(text)
  }
}
