package com.margelo.nitro.app.strokekit

import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.margelo.nitro.core.Promise
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers

class HybridQrScanner : HybridQrScannerSpec() {
  companion object : HybridQrScannerSpec.Companion {
    private val mainScope = CoroutineScope(Dispatchers.Main)
    private val options = GmsBarcodeScannerOptions.Builder()
      .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
      .build()

    override fun scan(): Promise<String> {
      val activity = StrokeKitModule.activity
        ?: return Promise.rejected(IllegalStateException("Stroke isn't on screen, so the scanner can't open."))
      return Promise.async(mainScope) {
        // Closing the scanner cancels the task: that reads as "no code".
        GmsBarcodeScanning.getClient(activity, options).startScan().awaitOrNull()?.rawValue ?: ""
      }
    }
  }
}
