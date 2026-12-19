package com.margelo.nitro.app.strokekit

import android.os.Build
import android.view.HapticFeedbackConstants

class HybridHaptics : HybridHapticsSpec() {
  companion object : HybridHapticsSpec.Companion {
    override fun impact() {
      StrokeKitModule.activity?.window?.decorView?.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
    }

    override fun success() {
      val constant = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS
      StrokeKitModule.activity?.window?.decorView?.performHapticFeedback(constant)
    }
  }
}
