package site.bancasoma.photo

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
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
    // Solo miniaturas del borrador. Se decodifican fuera del hilo de interfaz.
    AsyncFunction("sample") { uri: String, side: Int ->
      require(side == 48 || side == 64)
      require(uri.length <= 8000000 && uri.startsWith("data:image/"))
      val bytes = Base64.decode(uri.substringAfter(";base64,", ""), Base64.DEFAULT)
      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
      val width = options.outWidth
      val height = options.outHeight
      require(width in 1..32000 && height in 1..32000)
      options.inJustDecodeBounds = false
      options.inSampleSize = 1
      options.inPreferredConfig = Bitmap.Config.ARGB_8888
      while (maxOf(width, height) / options.inSampleSize > side * 4) {
        options.inSampleSize *= 2
      }
      val bitmap = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options))
      try {
        val sample = Bitmap.createScaledBitmap(bitmap, side, side, true)
        val pixels = IntArray(side * side)
        sample.getPixels(pixels, 0, side, 0, 0, side, side)
        if (sample !== bitmap) sample.recycle()
        mapOf("pixels" to pixels.toList(), "aspect" to width.toDouble() / height)
      } finally {
        bitmap.recycle()
      }
    }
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
