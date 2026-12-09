package expo.modules.launchconfig

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LaunchConfigModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LaunchConfig")

    Function("getLaunchConfig") {
      resolve()
    }
  }

  private fun resolve(): Map<String, String> {
    val context = requireNotNull(appContext.reactContext)
    val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    val extras = appContext.currentActivity?.intent?.extras
    val config = mutableMapOf<String, String>()
    val editor = preferences.edit()
    for (key in KEYS) {
      val value = extras?.getString(key)
      if (!value.isNullOrEmpty()) {
        editor.putString(key, value)
        config[key] = value
      } else {
        preferences.getString(key, null)?.let { config[key] = it }
      }
    }
    editor.apply()
    return config
  }

  companion object {
    private const val PREFERENCES = "workshop_launch_config"
    private val KEYS = listOf("WorkshopApiUrl", "WorkshopSentryEnvironment")
  }
}
