package com.margelo.nitro.app.strokekit

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context

class HybridClipboard : HybridClipboardSpec() {
  companion object : HybridClipboardSpec.Companion {
    override fun setString(text: String) {
      val activity = StrokeKitModule.activity ?: throw IllegalStateException("Stroke isn't on screen.")
      val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      clipboard.setPrimaryClip(ClipData.newPlainText("Stroke", text))
    }
  }
}
