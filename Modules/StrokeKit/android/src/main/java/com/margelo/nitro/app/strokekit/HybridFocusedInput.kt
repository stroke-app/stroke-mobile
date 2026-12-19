package com.margelo.nitro.app.strokekit

import android.widget.EditText
import com.margelo.nitro.core.Callback

class HybridFocusedInput : HybridFocusedInputSpec() {
  companion object : HybridFocusedInputSpec.Companion {
    override fun configure(traits: InputTraits): Boolean {
      val editor = StrokeKitModule.activity?.currentFocus as? EditText ?: return false
      editor.applyTraits(traits)
      return true
    }

    override fun addOnSubmitListener(listener: Callback<() -> Unit>): Subscription {
      StrokeKitModule.submitListeners.add(listener)
      return Subscription(Callback.native {
        StrokeKitModule.submitListeners.remove(listener)
        Unit
      })
    }
  }
}
