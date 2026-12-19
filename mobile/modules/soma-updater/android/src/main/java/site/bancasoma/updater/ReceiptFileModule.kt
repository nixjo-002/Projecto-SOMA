package site.bancasoma.updater

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class ReceiptFileModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ReceiptFile")
    AsyncFunction("prepare") { source: String, shared: Boolean ->
      val context = requireNotNull(appContext.reactContext)
      val uri = Uri.parse(source)
      require(uri.scheme == "content" || (!shared && uri.scheme == "file" &&
        File(requireNotNull(uri.path)).canonicalPath.startsWith(context.cacheDir.canonicalPath + "/")))
      val dir = File(context.cacheDir, "receipt-previews").apply { mkdirs() }
      dir.listFiles()?.filter { it.lastModified() < System.currentTimeMillis() - 3600000 }?.forEach { it.delete() }
      val file = File.createTempFile("receipt", ".tmp", dir)
      try {
        requireNotNull(context.contentResolver.openInputStream(uri)).use { input ->
          file.outputStream().use { output ->
            val buffer = ByteArray(8192)
            var total = 0
            while (true) {
              val count = input.read(buffer)
              if (count < 0) break
              total += count
              require(total <= 5 * 1024 * 1024)
              output.write(buffer, 0, count)
            }
          }
        }
        val isPdf = file.inputStream().use { input ->
          val header = ByteArray(5)
          input.read(header) == 5 && String(header) == "%PDF-"
        }
        val ext = if (isPdf) {
          ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
            PdfRenderer(fd).use { pdf ->
              require(pdf.pageCount == 1)
              pdf.openPage(0).use { page ->
                val scale = 2000.0 / maxOf(page.width, page.height)
                val bitmap = Bitmap.createBitmap((scale * page.width).toInt(), (scale * page.height).toInt(), Bitmap.Config.ARGB_8888)
                try {
                  bitmap.eraseColor(Color.WHITE)
                  page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                  file.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
                } finally { bitmap.recycle() }
              }
            }
          }
          "png"
        } else {
          val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          BitmapFactory.decodeFile(file.path, options)
          require(options.outWidth in 1..10000 && options.outHeight in 1..10000)
          when (options.outMimeType) {
            "image/png" -> "png"
            "image/jpeg" -> "jpg"
            "image/webp" -> "webp"
            else -> error("Formato no admitido")
          }
        }
        require(file.length() in 1L..5242880L)
        val preview = File(dir, file.nameWithoutExtension + "." + ext)
        check(file.renameTo(preview))
        Uri.fromFile(preview).toString()
      } finally { file.delete() }
    }
  }
}
