# Module 3 — Exercise 3 Reference Changes (D7)

Exact before/after code for Step 3 of [module-3-exercise-3.md](./module-3-exercise-3.md).

D7 blocks the JS thread (`com.facebook.react.runtime.JavaScript` on iOS, `mqt_v_js` on Android) for
three reasons:

1. **900 synchronous JSI crossings per cart update:** `computeTotals` calls `validateOrderItem`,
   `calculateLineItemPrice`, and `getFeatureFlag` synchronously inside a 300-item loop during
   render.
2. **Full-object marshaling:** each call sends the entire `Product` object across JSI into
   `NSDictionary` / `ReadableMap` (including nested descriptions and attributes), even though
   pricing only uses `price` and `quantity`.
3. **900 synchronous thread hops per update:** each of the three native functions blocks the JS
   thread waiting on `rulesQueue.sync` (iOS) or `rulesExecutor.submit(...).get()` (Android).

The four changes below collapse all of that into **one** `AsyncFunction("calculateCart")` call using
flat numeric arrays. Expo's `AsyncFunction` runs on a background queue by default
(`expo.modules.AsyncFunctionQueue` on iOS, `Queues.DEFAULT` on Android), so no `.runOnQueue(...)`
modifier is needed and neither the JS thread nor the Main thread is blocked.

---

## 1. `modules/pricing-engine/ios/PricingEngineModule.swift` (iOS)

Adds `AsyncFunction("calculateCart")` and `PricingRules.cart` taking flat `[Double]` and `[Int]`
arrays and returning `["total": ..., "lines": ...]`.

### Before (`modules/pricing-engine/ios/PricingEngineModule.swift`)

```swift
    Function("getFeatureFlag") { (key: String) -> Bool in
      self.rules.flag(key)
    }
  }
}
```

```swift
  func flag(_ key: String) -> Bool {
    rulesQueue.sync { !key.isEmpty }
  }
```

### After (`modules/pricing-engine/ios/PricingEngineModule.swift`)

```swift
    Function("getFeatureFlag") { (key: String) -> Bool in
      self.rules.flag(key)
    }

    AsyncFunction("calculateCart") { (prices: [Double], quantities: [Int]) -> [String: Any] in
      self.rules.cart(prices: prices, quantities: quantities)
    }
  }
}
```

```swift
  func flag(_ key: String) -> Bool {
    rulesQueue.sync { !key.isEmpty }
  }

  func cart(prices: [Double], quantities: [Int]) -> [String: Any] {
    var total = 0.0
    for (index, price) in prices.enumerated() {
      let quantity = index < quantities.count ? quantities[index] : 0
      total += price * Double(quantity)
    }
    return ["total": total, "lines": prices.count]
  }
```

**Apply this file with a patch**
([01-ios-pricing-engine.diff](./diffs/module-3-exercise-3/01-ios-pricing-engine.diff)):

```bash
git apply exercises/diffs/module-3-exercise-3/01-ios-pricing-engine.diff
```

---

## 2. `modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt` (Android)

Adds the same `AsyncFunction("calculateCart")` in Kotlin using primitive `DoubleArray` and
`IntArray` parameters to avoid JVM element boxing across JSI/JNI.

### Before (`modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt`)

```kotlin
    Function("getFeatureFlag") { key: String ->
      rules.flag(key)
    }
  }
}
```

```kotlin
  fun flag(key: String): Boolean = onRulesThread { key.isNotEmpty() }
```

### After (`modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt`)

```kotlin
    Function("getFeatureFlag") { key: String ->
      rules.flag(key)
    }

    AsyncFunction("calculateCart") { prices: DoubleArray, quantities: IntArray ->
      rules.cart(prices, quantities)
    }
  }
}
```

```kotlin
  fun flag(key: String): Boolean = onRulesThread { key.isNotEmpty() }

  fun cart(prices: DoubleArray, quantities: IntArray): Map<String, Any> {
    var total = 0.0
    prices.forEachIndexed { index, price ->
      total += price * quantities.getOrElse(index) { 0 }
    }
    return mapOf("total" to total, "lines" to prices.size)
  }
```

**Apply this file with a patch**
([02-android-pricing-engine.diff](./diffs/module-3-exercise-3/02-android-pricing-engine.diff)):

```bash
git apply exercises/diffs/module-3-exercise-3/02-android-pricing-engine.diff
```

---

## 3. `modules/pricing-engine/src/index.ts` (TypeScript Bindings)

Exposes `CartTotals` and `calculateCart(prices, quantities)` to JS/TS.

### Before (`modules/pricing-engine/src/index.ts`)

```ts
export type LineItemPrice = {
    id: number;
    subtotal: number;
    inspectedFields: number;
};

declare class PricingEngineModule extends NativeModule {
    calculateLineItemPrice(item: object, quantity: number): LineItemPrice;
    validateOrderItem(item: object): { id: number; valid: boolean; inspectedFields: number };
    getFeatureFlag(key: string): boolean;
}
```

### After (`modules/pricing-engine/src/index.ts`)

```ts
export type LineItemPrice = {
    id: number;
    subtotal: number;
    inspectedFields: number;
};

export type CartTotals = { total: number; lines: number };

declare class PricingEngineModule extends NativeModule {
    calculateLineItemPrice(item: object, quantity: number): LineItemPrice;
    validateOrderItem(item: object): { id: number; valid: boolean; inspectedFields: number };
    getFeatureFlag(key: string): boolean;
    calculateCart(prices: number[], quantities: number[]): Promise<CartTotals>;
}
```

**Apply this file with a patch**
([03-ts-bindings.diff](./diffs/module-3-exercise-3/03-ts-bindings.diff)):

```bash
git apply exercises/diffs/module-3-exercise-3/03-ts-bindings.diff
```

---

## 4. `src/scenarios/checkout/checkout-screen.tsx` (JS Caller)

Moves the pricing call out of render-blocking `useMemo` into `useEffect` via `useCartTotals`,
extracting only `price` and `quantity` into flat arrays and guarding state updates with a
`cancelled` flag so fast consecutive taps cannot let an older promise overwrite newer totals.

### Before (`src/scenarios/checkout/checkout-screen.tsx`)

```tsx
const totals = useMemo(
    () => (nativePricing ? computeTotals(cart) : computeTotalsInJs(cart)),
    [cart, nativePricing],
);
```

```tsx
function computeTotals(cart: CartLine[]): Totals {
    const started = performance.now();
    let total = 0;
    let nativeCalls = 0;
    for (const line of cart) {
        const validation = PricingEngine.validateOrderItem(line.product);
        const price = PricingEngine.calculateLineItemPrice(line.product, line.quantity);
        const enabled = PricingEngine.getFeatureFlag("pricing");
        nativeCalls += 3;
        if (validation.valid && enabled) {
            total += price.subtotal;
        }
    }
    return { total, nativeCalls, durationMs: performance.now() - started };
}
```

### After (`src/scenarios/checkout/checkout-screen.tsx`)

```tsx
const totals = useCartTotals(cart, nativePricing);
```

```tsx
const EMPTY_TOTALS: Totals = { total: 0, nativeCalls: 0, durationMs: 0 };

function useCartTotals(cart: CartLine[], nativePricing: boolean): Totals {
    const [nativeTotals, setNativeTotals] = useState(EMPTY_TOTALS);
    const jsTotals = useMemo(
        () => (nativePricing ? EMPTY_TOTALS : computeTotalsInJs(cart)),
        [cart, nativePricing],
    );

    useEffect(() => {
        if (!nativePricing) {
            return;
        }
        let cancelled = false;
        const started = performance.now();
        PricingEngine.calculateCart(
            cart.map((line) => line.product.price),
            cart.map((line) => line.quantity),
        ).then((result) => {
            if (!cancelled) {
                setNativeTotals({
                    total: result.total,
                    nativeCalls: 1,
                    durationMs: performance.now() - started,
                });
            }
        });
        return () => {
            cancelled = true;
        };
    }, [cart, nativePricing]);

    return nativePricing ? nativeTotals : jsTotals;
}
```

**Apply this file with a patch**
([04-checkout-screen.diff](./diffs/module-3-exercise-3/04-checkout-screen.diff)):

```bash
git apply exercises/diffs/module-3-exercise-3/04-checkout-screen.diff
```

---

## Apply All Four Patches at Once

```bash
git apply exercises/diffs/module-3-exercise-3/*.diff
```

To inspect or jump straight to the full Module 3 checkpoint branch instead:

```bash
git switch solution/module-3
```
