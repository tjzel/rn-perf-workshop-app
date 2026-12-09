# Module 3 — Exercise 3: Profile and Optimize Cart Pricing

Profile cart recalculation on the Checkout screen, inspect where the JS thread spends its time, and
refactor the native pricing path.

## Setup

1. Stay on branch `module-3` with your Exercise 2 fix applied (if starting from a clean `module-3`,
   apply `git apply diffs/exercise-2/*.diff` first).
2. Make sure the **Debug** dev build is installed and connected to Metro:

    ```bash
    # iOS simulator
    npx expo run:ios

    # Android emulator (for a USB device, run: adb reverse tcp:4600 tcp:4600 and prefix with EXPO_PUBLIC_API_URL=http://localhost:4600)
    npx expo run:android
    ```

3. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you. Only recording a new E2E test (Step 1) must be done by
    your coding agent.

4. In the app, open the Checkout screen (**Slow cart pricing**) and note the stats line under **Cart
   pricing** (`900 native calls` on Android / `4500 native calls` on iOS, plus the duration in ms).

## Steps

### 1. Record a Repeatable Baseline E2E Flow

Split launching the app from tapping the buttons so `launch:` does not disconnect the React
Profiler.

1. Prompt your coding agent (with Argent MCP connected) to record two E2E files live (do **not** tap
   the app manually during recording):

    ```text
    Using Argent MCP live recording (e2e-start-recording -> e2e-add-step -> e2e-finish-recording), record two E2E files for com.swmansion.workshopops:

    1. Standalone setup .argent/e2e/m3-d7-open.yaml: restart-app (launch:), wait for testID="m3-d7", tap m3-d7, and wait for testID="recalculate-cart" and the text "native calls".
    2. Interaction fragment .argent/e2e/m3-d7-pricing.yaml (no launch:; set the open flow as executionPrerequisite): wait for testID="recalculate-cart", tap testID="recalculate-cart" twice (waiting for "native calls" after each tap), tap testID="bump-quantities", and wait for "native calls".

    Wait on elements, not on idle: true. If any tap records as brittle coordinates, replace it with tap: { id: ... } using the element's testID. Do not write YAML from memory.
    ```

2. Replay both files from your terminal:

    ```bash
    argent e2e run m3-d7-open --device "$ARGENT_UDID"
    argent e2e run m3-d7-pricing --device "$ARGENT_UDID"
    ```

3. Capture a baseline React + Native profile:

    ```bash
    argent e2e run m3-d7-open --device "$ARGENT_UDID"
    argent run react-profiler-start
    argent run native-profiler-start
    argent e2e run m3-d7-pricing --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d7-baseline-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > d7-baseline-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > d7-baseline-combined.md
    argent run profiler-cpu-query --mode top_functions
    ```

4. Investigate the React Profiler CPU profile (`_cpu.json`) in
   [speedscope.app](https://www.speedscope.app/).
5. Investigate suspects with Argent queries:

    ```bash
    argent run profiler-cpu-query --mode call_tree --function_name computeTotals
    argent run profiler-stack-query --mode thread_breakdown
    ```

6. Inspect the results:
    - Native calls per update (`900` on Android / `4500` on iOS).
    - **JS CPU profile (speedscope / `call_tree`):** JS-thread time spent in `computeTotals`,
      `validateOrderItem`, `calculateLineItemPrice`, and `getFeatureFlag`.
    - **Native trace on the JS thread (`com.facebook.react.runtime.JavaScript` in Instruments /
      `Perf sample` flamegraph on `mqt_v_js` in Perfetto / `thread_breakdown`):** native
      `NSDictionary` (iOS) or `convertJSIArgsToJNI` / `MapFrontendConverter` (Android) object
      conversion running synchronously on the JS thread.

### 2. Inspect the Slow Code

Read these three files:

- JS caller:
  [`src/scenarios/checkout/checkout-screen.tsx:224-238`](./src/scenarios/checkout/checkout-screen.tsx#L224-L238)
  (`computeTotals`)
- TS bindings:
  [`modules/pricing-engine/src/index.ts:9-13`](./modules/pricing-engine/src/index.ts#L9-L13)
- Native module:
    - iOS:
      [`modules/pricing-engine/ios/PricingEngineModule.swift:10-42`](./modules/pricing-engine/ios/PricingEngineModule.swift#L10-L42)
    - Android:
      [`modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt:14-46`](./modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt#L14-L46)

`computeTotals` loops over the cart items (300 on Android, 1,500 on iOS), making 3 synchronous JSI
calls per item. Each call passes the full `Product` object (descriptions, attributes, nested
objects) across JSI and synchronously hops onto `rulesQueue.sync` (iOS) or the `PricingRules`
executor (Android).

### 3. Replace the Loop with One Async Call and Flat Arrays

Replace the per-item synchronous JSI calls with one batched `AsyncFunction("calculateCart")` taking
flat numeric arrays (`prices`, `quantities`) so the work runs off the JS thread and does not get
bottlenecked on unnecessary object conversions.

Apply the patches and inspect the changes across all four files in your IDE (or with `git diff`):

```bash
git apply diffs/exercise-3/*.diff
```

### 4. Rebuild, Replay, and Compare

1. Rebuild the Debug dev build (native Swift/Kotlin code changed):

    ```bash
    # iOS simulator
    npx expo run:ios

    # Android emulator (for a USB device, prefix with EXPO_PUBLIC_API_URL=http://localhost:4600)
    npx expo run:android
    ```

2. Run the exact same flow under both profilers:

    ```bash
    argent e2e run m3-d7-open --device "$ARGENT_UDID"
    argent run react-profiler-start
    argent run native-profiler-start
    argent e2e run m3-d7-pricing --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d7-after-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > d7-after-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > d7-after-combined.md
    argent run profiler-cpu-query --mode top_functions
    argent run profiler-stack-query --mode thread_breakdown
    ```

3. Inspect the results after the fix.

## What to Verify

- [ ] After rebuilding and tapping **Recalculate** and **+1 all**, `/checkout` shows
      `1 native calls` instead of `900` (Android) / `4500` (iOS) and is much faster.
- [ ] Comparing before and after profiles, the JS thread (`mqt_v_js` on Android,
      `com.facebook.react.runtime.JavaScript` on iOS) no longer shows per-item `NSDictionary` /
      `MapFrontendConverter` object-conversion spikes.

## Checkpoint Branch

To inspect or switch to the full Module 3 solution:

```bash
git switch solution/module-3
```
