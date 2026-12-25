package site.bancasoma.updater

import android.app.NotificationManager
import android.content.Context
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SomaFeedbackModule : Module() {
  private var last = -5000L

  override fun definition() = ModuleDefinition {
    Name("SomaFeedback")
    View(SomaGreetingView::class) {}
    Function("enabled") { key: String ->
      appContext.reactContext?.getSharedPreferences("soma_feedback", Context.MODE_PRIVATE)?.getBoolean(key, true) ?: true
    }
    Function("setEnabled") { key: String, value: Boolean ->
      appContext.reactContext?.getSharedPreferences("soma_feedback", Context.MODE_PRIVATE)?.edit()?.putBoolean(key, value)?.apply()
      Unit
    }
    AsyncFunction("reactTo") { effect: String ->
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val now = SystemClock.elapsedRealtime()
      if (!activity.hasWindowFocus() || now - last < 1500) return@AsyncFunction null
      last = now
      val prefs = activity.getSharedPreferences("soma_feedback", Context.MODE_PRIVATE)
      if (activity.getSystemService(NotificationManager::class.java).currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL) return@AsyncFunction null
      val audio = activity.getSystemService(AudioManager::class.java)
      if (audio.ringerMode == AudioManager.RINGER_MODE_SILENT) return@AsyncFunction null
      if (prefs.getBoolean("haptic", true)) activity.runOnUiThread {
        if (activity.hasWindowFocus()) activity.window.decorView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
      }
      if (effect != "error" && prefs.getBoolean("sound", true) && audio.ringerMode == AudioManager.RINGER_MODE_NORMAL && audio.getStreamVolume(AudioManager.STREAM_MUSIC) > 0) {
        val sound = when (effect) {
          "receipt" -> R.raw.soma_paper
          "goal", "close" -> R.raw.soma_pop
          else -> R.raw.soma_coin
        }
        val player = MediaPlayer.create(activity, sound) ?: return@AsyncFunction null
        try {
          player.setVolume(0.4f, 0.4f)
          player.setOnCompletionListener { it.release() }
          player.setOnErrorListener { p, _, _ -> p.release(); true }
          player.start()
        } catch (e: RuntimeException) {
          player.release()
        }
      }
      Unit
    }
  }
}
