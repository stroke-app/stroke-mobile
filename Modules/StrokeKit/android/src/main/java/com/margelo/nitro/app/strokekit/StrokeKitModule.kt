package com.margelo.nitro.app.strokekit

import android.app.Activity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callSync
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.lang.ref.WeakReference

/** The current activity, for the scanner and haptics, and whether it is in the foreground. */
object StrokeKitModule : NitroActivityInitializer {
  private var current: WeakReference<Activity>? = null
  internal var isActive = true
    private set
  internal val lifecycleListeners = mutableSetOf<Callback<(active: Boolean) -> Unit>>()
  internal val submitListeners = mutableSetOf<Callback<() -> Unit>>()

  val activity: Activity?
    get() = current?.get()?.takeUnless { it.isFinishing || it.isDestroyed }

  override fun onCreate(activity: NitroActivity) {
    current = WeakReference(activity)
    activity.lifecycle.addObserver(
      LifecycleEventObserver { _, event ->
        val active = when (event) {
          Lifecycle.Event.ON_START -> true
          Lifecycle.Event.ON_STOP -> false
          else -> return@LifecycleEventObserver
        }
        if (active == isActive) return@LifecycleEventObserver
        isActive = active
        for (listener in lifecycleListeners.toList()) listener.callSync(active)
      },
    )
  }
}
