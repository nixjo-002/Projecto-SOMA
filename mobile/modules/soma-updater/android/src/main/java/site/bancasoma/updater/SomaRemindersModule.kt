package site.bancasoma.updater

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val CHANNEL = "soma_due"
private const val PREFS = "soma_due_v1"

private fun allowed(context: Context): Boolean {
  if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
  if (Build.VERSION.SDK_INT >= 26) {
    val channel = context.getSystemService(NotificationManager::class.java).getNotificationChannel(CHANNEL)
    if (channel?.importance == NotificationManager.IMPORTANCE_NONE) return false
  }
  return true
}

private fun alarm(context: Context, account: String, time: Long): PendingIntent {
  val intent = Intent(context, ReminderReceiver::class.java)
    .setData(Uri.Builder().scheme("soma-reminder").authority("due").appendPath(account).appendPath(time.toString()).build())
  return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE)
}

class SomaRemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SomaReminders")
    AsyncFunction("enabled") { allowed(requireNotNull(appContext.reactContext)) }
    AsyncFunction("replace") { account: String, dates: List<String> ->
      val context = requireNotNull(appContext.reactContext)
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val manager = context.getSystemService(AlarmManager::class.java)
      val now = System.currentTimeMillis()
      val next = dates.mapNotNull { it.toLongOrNull() }.filter { it > now }.distinct().sorted().take(32)
      val old = prefs.getStringSet(account, emptySet()).orEmpty().mapNotNull { it.toLongOrNull() }
      for (time in old - next.toSet()) manager.cancel(alarm(context, account, time))
      // Reponer también después de un reinicio. Reusar el PendingIntent sustituye la alarma anterior.
      for (time in next) manager.set(AlarmManager.RTC, time, alarm(context, account, time))
      prefs.edit().putStringSet(account, next.map { it.toString() }.toSet()).apply()
      if (next.isEmpty()) context.getSystemService(NotificationManager::class.java).cancel(account, 10)
    }
  }
}

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val path = intent.data?.pathSegments ?: return
    if (path.size != 2) return
    val (account, time) = path
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val scheduled = prefs.getStringSet(account, emptySet()).orEmpty()
    if (time !in scheduled) return
    prefs.edit().putStringSet(account, scheduled - time).apply()
    val due = time.toLongOrNull() ?: return
    if (System.currentTimeMillis() - due !in 0L..86400000L || !allowed(context)) return
    val manager = context.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "Vencimientos", NotificationManager.IMPORTANCE_DEFAULT))
    }
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    val open = PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE)
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_popup_reminder)
      .setContentTitle("Recordatorio de SOMA")
      .setContentText("Entra a la aplicación y revisa tus próximos vencimientos.")
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setAutoCancel(true).setContentIntent(open).build()
    try {
      manager.notify(account, 10, notification)
    } catch (_: SecurityException) {
      // El permiso puede revocarse entre la comprobación y la entrega.
    }
  }
}
