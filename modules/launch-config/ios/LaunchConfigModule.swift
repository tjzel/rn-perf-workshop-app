import ExpoModulesCore
import Foundation

public class LaunchConfigModule: Module {
  private static let keys = ["WorkshopApiUrl", "WorkshopSentryEnvironment"]
  private static let storedPrefix = "LaunchConfig.stored."

  public func definition() -> ModuleDefinition {
    Name("LaunchConfig")

    Function("getLaunchConfig") { () -> [String: String] in
      LaunchConfigModule.resolve()
    }
  }

  static func resolve() -> [String: String] {
    let defaults = UserDefaults.standard
    let arguments = defaults.volatileDomain(forName: UserDefaults.argumentDomain)
    var config: [String: String] = [:]
    for key in keys {
      if let value = arguments[key] as? String, !value.isEmpty {
        defaults.set(value, forKey: storedPrefix + key)
        config[key] = value
      } else if let stored = defaults.string(forKey: storedPrefix + key) {
        config[key] = stored
      }
    }
    return config
  }
}
