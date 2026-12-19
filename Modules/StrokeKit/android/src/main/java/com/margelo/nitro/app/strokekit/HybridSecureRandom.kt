package com.margelo.nitro.app.strokekit

import com.margelo.nitro.core.ArrayBuffer
import java.security.SecureRandom

class HybridSecureRandom : HybridSecureRandomSpec() {
  companion object : HybridSecureRandomSpec.Companion {
    private val random = SecureRandom()

    override fun bytes(count: Double): ArrayBuffer {
      val size = count.toInt()
      require(size in 0..65536) { "Ask for 0 to 65536 random bytes, not $size." }
      val out = ByteArray(size)
      random.nextBytes(out)
      return ArrayBuffer.copy(out)
    }
  }
}
