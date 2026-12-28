package site.bancasoma.photo

import android.app.Activity
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

class SomaPhotoModule : Module() {
  private val request = 48127
  private var pending: Promise? = null
  private var token: String? = null
  private val available = BuildConfig.STUDIO && Build.VERSION.SDK_INT >= 28

  override fun definition() = ModuleDefinition {
    Name("SomaPhoto")
    Constant("available") { available }
    AsyncFunction("choose") { promise: Promise ->
      val activity = appContext.currentActivity
      if (!available || activity == null || pending != null) {
        promise.reject("E_UNAVAILABLE", "Editor no disponible", null)
        return@AsyncFunction
      }
      val id = UUID.randomUUID().toString()
      pending = promise
      token = id
      try {
        activity.startActivityForResult(Intent()
          .setClassName(activity, "site.bancasoma.photolab.Studio")
          .putExtra("somaPhoto", id), request)
      } catch (error: Exception) {
        pending = null
        token = null
        promise.reject("E_LAUNCH", "No se pudo abrir el editor", error)
      }
    }.runOnQueue(Queues.MAIN)
    OnActivityResult { activity, result ->
      if (result.requestCode != request) return@OnActivityResult
      val callback = pending ?: return@OnActivityResult
      val output = File(activity.cacheDir, "soma-photo-$token.jpg")
      pending = null
      token = null
      if (result.resultCode != Activity.RESULT_OK) {
        output.delete()
        callback.resolve(null)
      } else if (output.length() in 1L..675000L) {
        callback.resolve(android.net.Uri.fromFile(output).toString())
      } else {
        output.delete()
        callback.reject("E_PHOTO", "No se pudo preparar la foto", null)
      }
    }
  }
}
