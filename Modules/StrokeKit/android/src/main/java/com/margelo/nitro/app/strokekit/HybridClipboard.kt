package com.margelo.nitro.app.strokekit

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import com.margelo.nitro.core.Promise
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers

class HybridClipboard : HybridClipboardSpec() {
  companion object : HybridClipboardSpec.Companion {
    override fun setString(text: String) {
      val activity = StrokeKitModule.activity ?: throw IllegalStateException("Stroke isn't on screen.")
      val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      clipboard.setPrimaryClip(ClipData.newPlainText("Stroke", text))
    }

    private val mainScope = CoroutineScope(Dispatchers.Main)

    override fun getString(): Promise<String> {
      val activity = StrokeKitModule.activity
        ?: return Promise.rejected(IllegalStateException("Stroke isn't on screen."))
      return Promise.async(mainScope) {
        val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(activity)?.toString() ?: ""
      }
    }
  }
}
