package site.bancasoma.updater

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PlayVersionModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlayVersion")
    AsyncFunction("required") { promise: Promise ->
      val context = requireNotNull(appContext.reactContext)
      AppUpdateManagerFactory.create(context).appUpdateInfo
        .addOnSuccessListener { info ->
          when (info.updateAvailability()) {
            UpdateAvailability.UPDATE_NOT_AVAILABLE -> promise.resolve(false)
            UpdateAvailability.UPDATE_AVAILABLE,
            UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS -> promise.resolve(true)
            else -> promise.reject("UNKNOWN", "Google Play no confirmó la versión", null)
          }
        }
        .addOnFailureListener { promise.reject("PLAY", "Google Play no respondió", it) }
      Unit
    }
  }
}
