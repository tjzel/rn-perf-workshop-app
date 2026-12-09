import ExpoModulesCore
import Foundation

public class PricingEngineModule: Module {
  private let rules = PricingRules()

  public func definition() -> ModuleDefinition {
    Name("PricingEngine")

    Function("calculateLineItemPrice") { (item: [String: Any], quantity: Int) -> [String: Any] in
      self.rules.price(item: item, quantity: quantity)
    }

    Function("validateOrderItem") { (item: [String: Any]) -> [String: Any] in
      self.rules.validate(item: item)
    }

    Function("getFeatureFlag") { (key: String) -> Bool in
      self.rules.flag(key)
    }

    AsyncFunction("calculateCart") { (prices: [Double], quantities: [Int]) -> [String: Any] in
      self.rules.cart(prices: prices, quantities: quantities)
    }
  }
}

final class PricingRules {
  private let rulesQueue = DispatchQueue(label: "com.workshop.pricing-rules")

  func price(item: [String: Any], quantity: Int) -> [String: Any] {
    let fieldCount = countFields(item)
    let unitPrice = (item["price"] as? NSNumber)?.doubleValue ?? 0
    let subtotal = rulesQueue.sync { unitPrice * Double(quantity) }
    return ["id": item["id"] ?? 0, "subtotal": subtotal, "inspectedFields": fieldCount]
  }

  func validate(item: [String: Any]) -> [String: Any] {
    let fieldCount = countFields(item)
    let valid = rulesQueue.sync { (item["price"] as? NSNumber)?.doubleValue ?? 0 > 0 }
    return ["id": item["id"] ?? 0, "valid": valid, "inspectedFields": fieldCount]
  }

  func flag(_ key: String) -> Bool {
    rulesQueue.sync { !key.isEmpty }
  }

  func cart(prices: [Double], quantities: [Int]) -> [String: Any] {
    guard flag("pricing") else {
      return ["total": 0.0, "lines": prices.count]
    }
    var total = 0.0
    for (index, price) in prices.enumerated() where price > 0 {
      let quantity = index < quantities.count ? quantities[index] : 0
      total += price * Double(quantity)
    }
    return ["total": total, "lines": prices.count]
  }

  private func countFields(_ value: Any) -> Int {
    if let dictionary = value as? [String: Any] {
      return dictionary.values.reduce(dictionary.count) { $0 + countFields($1) }
    }
    if let array = value as? [Any] {
      return array.reduce(array.count) { $0 + countFields($1) }
    }
    return 0
  }
}
