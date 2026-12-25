package site.bancasoma.updater

import android.content.Context
import android.graphics.*
import android.os.SystemClock
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** Coordinates follow the 512 × 512 greeting artwork. */
class SomaGreetingView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val image = BitmapFactory.decodeResource(resources, R.drawable.soma_hello)
  private val ink = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  // A continuous surface keeps the sticker outline joined at the wrist.
  // Only the first second needs the mesh. Keep its buffers across frames.
  private val divisions = 64
  private val vertices = FloatArray(2 * (divisions + 1) * (divisions + 1))

  private fun ramp(value: Float, from: Float, to: Float): Float {
    val u = ((value - from) / (to - from)).coerceIn(0f, 1f)
    return u * u * (3f - 2f * u)
  }

  private fun drawWave(canvas: Canvas, phase: Float) {
    var index = 0
    for (row in 0..divisions) {
      val y = row * 512f / divisions
      // Lock the orange marks above the fingers and the sleeve below.
      val hand = ramp(y, 192f, 208f) * (1f - ramp(y, 305f, 344f))
      for (column in 0..divisions) {
        val x = column * 512f / divisions
        val thumb = ramp(y, 201f, 238f)
        val weight = hand * (1f - ramp(x, 151f + thumb * 44f, 211f + thumb * 29f))
        val sway = phase * weight
        vertices[index++] = x + (333f - y) * sway
        vertices[index++] = y + (x - 136f) * sway * 0.38f * ramp(y, 209f, 249f)
      }
    }
    canvas.drawBitmapMesh(image, divisions, divisions, vertices, 0, null, 0, ink)
  }

  private val leftEye = Path().apply {
    moveTo(232f, 224f)
    lineTo(293f, 227f)
    lineTo(298f, 280f)
    lineTo(230f, 280f)
    close()
  }
  private val rightEye = Path().apply {
    moveTo(327f, 196f)
    lineTo(389f, 195f)
    lineTo(390f, 251f)
    lineTo(329f, 276f)
    close()
  }
  private val lid = Path()
  private var start = 0L
  private var blink = 0L

  init { setWillNotDraw(false) }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    start = SystemClock.uptimeMillis()
    blink = 1400L
    invalidate()
  }

  private fun closeEye(canvas: Canvas, outline: Path, x: Float, y: Float, amount: Float) {
    canvas.save()
    canvas.clipPath(outline)
    ink.style = Paint.Style.FILL
    ink.color = 0xff00932c.toInt()
    val edge = y - 41f + amount * 70f
    canvas.drawRect(x - 38f, y - 50f, x + 38f, edge, ink)
    if (amount > 0.56f) {
      ink.style = Paint.Style.STROKE
      ink.strokeWidth = 8f
      ink.strokeCap = Paint.Cap.ROUND
      ink.color = 0xff032a12.toInt()
      lid.rewind()
      lid.moveTo(x - 25f, y)
      lid.quadTo(x, y + 15f, x + 24f, y - 5f)
      canvas.drawPath(lid, ink)
    }
    canvas.restore()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (!isShown || !hasWindowFocus()) return
    val t = SystemClock.uptimeMillis() - start
    val breath = ((1 - cos(2 * PI * t / 3900)) / 2).toFloat()
    val wave = if (t < 1080) (0.085 * sin(4 * PI * t / 1080) * sin(PI * t / 1080)).toFloat() else 0f
    canvas.save()
    canvas.scale(width / 512f, height / 512f)
    canvas.scale(1f + 0.008f * breath, 1f + 0.016f * breath, 256f, 464f)
    ink.style = Paint.Style.FILL
    if (wave != 0f) drawWave(canvas, wave)
    else canvas.drawBitmap(image, 0f, 0f, ink)
    if (t >= blink) {
      val elapsed = t - blink
      val amount = minOf(elapsed / 80f, 1f, (210 - elapsed) / 90f)
      if (amount > 0f) {
        closeEye(canvas, leftEye, 264f, 253f, amount)
        closeEye(canvas, rightEye, 358f, 229f, amount)
      }
      if (elapsed >= 210) blink = t + Random.nextLong(3400, 6900)
    }
    canvas.restore()
    postInvalidateDelayed(if (t < 1080 || t >= blink - 60) 24L else 66L)
  }

  override fun onWindowFocusChanged(focused: Boolean) {
    super.onWindowFocusChanged(focused)
    if (focused) invalidate()
  }
}
