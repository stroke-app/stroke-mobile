package com.margelo.nitro.app.strokekit

import com.google.android.gms.tasks.Task
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

/** The task's result, null when it was cancelled; throws its failure. */
internal suspend fun <T> Task<T>.awaitOrNull(): T? = suspendCancellableCoroutine { cont ->
  addOnSuccessListener { cont.resume(it) }
  addOnCanceledListener { cont.resume(null) }
  addOnFailureListener { cont.resumeWithException(it) }
}
