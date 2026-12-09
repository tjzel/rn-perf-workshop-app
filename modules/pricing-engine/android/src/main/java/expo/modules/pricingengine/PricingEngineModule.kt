package expo.modules.pricingengine

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Callable
import java.util.concurrent.Executors

class PricingEngineModule : Module() {
  private val rules = PricingRules()

  override fun definition() = ModuleDefinition {
    Name("PricingEngine")

    Function("calculateLineItemPrice") { item: Map<String, Any?>, quantity: Int ->
      rules.price(item, quantity)
    }

    Function("validateOrderItem") { item: Map<String, Any?> ->
      rules.validate(item)
    }

    Function("getFeatureFlag") { key: String ->
      rules.flag(key)
    }

    AsyncFunction("calculateCart") { prices: DoubleArray, quantities: IntArray ->
      rules.cart(prices, quantities)
    }
  }
}

class PricingRules {
  private val rulesExecutor = Executors.newSingleThreadExecutor { runnable -> Thread(runnable, "PricingRules") }

  fun price(item: Map<String, Any?>, quantity: Int): Map<String, Any?> {
    val fieldCount = countFields(item)
    val unitPrice = (item["price"] as? Number)?.toDouble() ?: 0.0
    val subtotal = onRulesThread { unitPrice * quantity }
    return mapOf("id" to item["id"], "subtotal" to subtotal, "inspectedFields" to fieldCount)
  }

  fun validate(item: Map<String, Any?>): Map<String, Any?> {
    val fieldCount = countFields(item)
    val valid = onRulesThread { ((item["price"] as? Number)?.toDouble() ?: 0.0) > 0.0 }
    return mapOf("id" to item["id"], "valid" to valid, "inspectedFields" to fieldCount)
  }

  fun flag(key: String): Boolean = onRulesThread { key.isNotEmpty() }

  fun cart(prices: DoubleArray, quantities: IntArray): Map<String, Any> {
    if (!flag("pricing")) {
      return mapOf("total" to 0.0, "lines" to prices.size)
    }
    var total = 0.0
    prices.forEachIndexed { index, price ->
      if (price > 0.0) {
        total += price * quantities.getOrElse(index) { 0 }
      }
    }
    return mapOf("total" to total, "lines" to prices.size)
  }

  private fun <T> onRulesThread(block: () -> T): T = rulesExecutor.submit(Callable { block() }).get()

  private fun countFields(value: Any?): Int = when (value) {
    is Map<*, *> -> value.values.fold(value.size) { acc, child -> acc + countFields(child) }
    is List<*> -> value.fold(value.size) { acc, child -> acc + countFields(child) }
    else -> 0
  }
}
