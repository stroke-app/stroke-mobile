package com.margelo.nitro.app.strokekit

import com.margelo.nitro.core.Callback

class HybridAppLifecycle : HybridAppLifecycleSpec() {
  companion object : HybridAppLifecycleSpec.Companion {
    override val isActive: Boolean
      get() = StrokeKitModule.isActive

    override fun addListener(listener: Callback<(active: Boolean) -> Unit>): Subscription {
      StrokeKitModule.lifecycleListeners.add(listener)
      return Subscription(Callback.native {
        StrokeKitModule.lifecycleListeners.remove(listener)
        Unit
      })
    }
  }
}
