internal import Foundation
internal import NitroModules
internal import Security

final class HybridSecureRandom: HybridSecureRandomSpec {
  static func bytes(count: Double) throws -> ArrayBuffer {
    let size = Int(count)
    guard (0...65536).contains(size) else {
      throw RuntimeError("Ask for 0 to 65536 random bytes, not \(size).")
    }
    var data = Data(count: size)
    let status = data.withUnsafeMutableBytes { buffer in
      SecRandomCopyBytes(kSecRandomDefault, size, buffer.baseAddress!)
    }
    guard status == errSecSuccess || size == 0 else {
      throw RuntimeError("The system random generator failed (\(status)).")
    }
    return try ArrayBuffer.copy(data: data)
  }
}
