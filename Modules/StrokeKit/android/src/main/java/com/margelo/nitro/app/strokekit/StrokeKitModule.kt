package com.margelo.nitro.app.strokekit

import android.app.Activity
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.lang.ref.WeakReference

/** Keeps the current activity for the scanner, which opens on top of it. */
object StrokeKitModule : NitroActivityInitializer {
  private var current: WeakReference<Activity>? = null

  val activity: Activity?
    get() = current?.get()?.takeUnless { it.isFinishing || it.isDestroyed }

  override fun onCreate(activity: NitroActivity) {
    current = WeakReference(activity)
  }
}
