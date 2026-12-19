package com.margelo.nitro.app.strokekit

import android.graphics.Typeface
import android.text.InputType
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import com.margelo.nitro.core.callSync
import java.util.WeakHashMap

private val applied = WeakHashMap<EditText, InputTraits>()

/**
 * Applies the traits once: the same traits again leave the field alone, so
 * the keyboard isn't restarted on every caret move. The caret stays put.
 */
internal fun EditText.applyTraits(traits: InputTraits) {
  if (applied[this] == traits) return
  applied[this] = traits
  val multiline = (inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE) != 0
  var type = InputType.TYPE_CLASS_TEXT
  if (multiline) type = type or InputType.TYPE_TEXT_FLAG_MULTI_LINE
  if (!traits.autocorrect) type = type or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
  type = type or when {
    traits.secure -> InputType.TYPE_TEXT_VARIATION_PASSWORD
    !traits.autocorrect -> InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
    else -> 0
  }
  val start = selectionStart
  val end = selectionEnd
  inputType = type
  typeface = if (traits.monospace || traits.secure) Typeface.MONOSPACE else Typeface.DEFAULT
  if (start >= 0 && end >= 0 && end <= text.length) setSelection(start, end)
  if (!multiline) {
    imeOptions = EditorInfo.IME_ACTION_DONE
    setOnEditorActionListener { _, action, _ ->
      if (action == EditorInfo.IME_ACTION_DONE) {
        for (listener in StrokeKitModule.submitListeners.toList()) listener.callSync()
        true
      } else {
        false
      }
    }
  }
}
