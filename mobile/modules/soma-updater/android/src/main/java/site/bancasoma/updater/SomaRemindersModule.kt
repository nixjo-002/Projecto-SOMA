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

// Keep both opt-ins independent. Existing installations only have the combined key,
// which contained group dates before subscription reminders were introduced.
@Synchronized
private fun schedule(context: Context, account: String, dates: List<String>, services: Boolean, due: List<String> = emptyList()) {
  val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  val manager = context.getSystemService(AlarmManager::class.java)
  val now = System.currentTimeMillis()
  val old = prefs.getStringSet(account, emptySet()).orEmpty()
  val groupKey = "groups:$account"
  val serviceKey = "services:$account"
  fun future(values: Collection<String>) = values.mapNotNull { it.toLongOrNull() }
    .filter { it > now }.distinct().sorted().take(32).map { it.toString() }.toSet()
  val group = future(if (services) prefs.getStringSet(groupKey, old).orEmpty() else dates)
  val plans = future(if (services) dates else prefs.getStringSet(serviceKey, emptySet()).orEmpty())
  val next = group + plans
  if (!services) {
    val deadlines = dates.zip(due).filter { it.first in group }.map { it.first + "/" + it.second }.toSet()
    prefs.edit().putStringSet("deadlines:$account", deadlines).apply()
  }
  for (time in old - next) manager.cancel(alarm(context, account, time.toLong()))
  // Identical intents replace earlier alarms, even when two plans are due together.
  for (time in next) manager.set(AlarmManager.RTC, time.toLong(), alarm(context, account, time.toLong()))
  prefs.edit().putStringSet(groupKey, group).putStringSet(serviceKey, plans).putStringSet(account, next).apply()
  if (next.isEmpty()) context.getSystemService(NotificationManager::class.java).cancel(account, 10)
}

class SomaRemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SomaReminders")
    AsyncFunction("enabled") { allowed(requireNotNull(appContext.reactContext)) }
    AsyncFunction("replace") { account: String, dates: List<String> ->
      schedule(requireNotNull(appContext.reactContext), account, dates, false)
    }
    AsyncFunction("replaceDated") { account: String, dates: List<String>, due: List<String> ->
      schedule(requireNotNull(appContext.reactContext), account, dates, false, due)
    }
    AsyncFunction("replaceServices") { account: String, dates: List<String> ->
      schedule(requireNotNull(appContext.reactContext), account, dates, true)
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
    val service = time in prefs.getStringSet("services:$account", emptySet()).orEmpty()
    val group = time in prefs.getStringSet("groups:$account", emptySet()).orEmpty()
    val deadline = prefs.getStringSet("deadlines:$account", emptySet()).orEmpty()
      .firstOrNull { it.startsWith("$time/") }?.substringAfter("/")?.toLongOrNull()
    // Ecuador continental (UTC-5). Android puede entregar la alarma al día siguiente.
    fun day(ms: Long) = (ms - 18000000L) / 86400000L
    val days = deadline?.let { day(it) - day(System.currentTimeMillis()) }
    val message = when {
      service && group -> "Revisa los vencimientos de tus grupos y servicios."
      service -> "Revisa tus suscripciones en Perfil · Mis servicios."
      else -> "Consulta el importe y los conceptos pendientes en SOMA."
    }
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.soma_notice)
      .setLargeIcon(android.graphics.BitmapFactory.decodeResource(context.resources, R.drawable.soma_notice_due,
        android.graphics.BitmapFactory.Options().apply { inSampleSize = 2 }))
      .setColor(context.getColor(R.color.soma_notice_green))
      .setContentTitle(when {
        service && group -> "Vencimientos de grupos y servicios"
        service -> "Renovación de servicios"
        days == 0L -> "Tu pago vence hoy"
        days == 1L -> "Tu pago vence mañana"
        else -> "Vencimiento de tu grupo"
      })
      .setContentText(message)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setAutoCancel(true).setContentIntent(open).build()
    try {
      manager.notify(account, 10, notification)
    } catch (_: SecurityException) {
      // El permiso puede revocarse entre la comprobación y la entrega.
    }
  }
}
