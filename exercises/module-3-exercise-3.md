# Module 3 — Exercise 3: Fix a Synchronous JSI Loop (D7)

Measure the native call count, object-marshaling cost, and JS-thread freeze (`mqt_v_js` on Android,
`com.facebook.react.runtime.JavaScript` on iOS) in D7 on `/checkout`, then replace the per-item loop
with one async call using flat numeric arrays.

## Compatible Targets

| Target                  | Status        | Notes                                                                      |
| ----------------------- | ------------- | -------------------------------------------------------------------------- |
| iOS simulator           | Supported     | Full Argent E2E and React + Native profiling                               |
| Physical iPhone         | Not supported | Argent React/Native profilers require an iOS simulator                     |
| Android emulator        | Supported     | Full Argent E2E and React + Native profiling                               |
| Physical Android device | Supported     | Real CPU timings for JSI marshaling; needs `adb reverse tcp:4600 tcp:4600` |

## Setup

1. Continue from your Exercise 2 fix, or switch to the post-D5 checkpoint (and rebuild the native
   app if you switched):

    ```bash
    git switch step/module-3-d5-sqlite-lock-contention
    ```

2. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you. Only recording a new E2E test (Step 1) must be done by
    your coding agent.

3. In the app, tap **`D7  Synchronous per-item JSI calls`** (`Order Sync & Checkout`, which keeps D7
   enabled via `module=3`).
4. Look at the stats line below the `Total` amount (under the **Recalculate** and **+1 all**
   buttons): it shows `900 native calls` (3 calls per item × 300 cart items) and the synchronous
   duration in ms.

## Steps

### 1. Record a Baseline E2E Flow and Profile It

Split launching the app from tapping the buttons so `launch:` does not disconnect the React
Profiler.

1. Prompt your coding agent (with Argent MCP connected) to record the split pair live (do **not**
   tap the app manually during recording):

    > "Using Argent MCP live recording (`e2e-start-recording` → `e2e-add-step` →
    > `e2e-finish-recording`), record two E2E files for `com.swmansion.workshopops`:
    >
    > 1. Standalone setup `.argent/e2e/m3-d7-open.yaml`: `restart-app` (`launch:`), wait for
    >    `testID="m3-d7"` (the dev client may still show "Refreshing…" right after restart), tap
    >    `m3-d7`, and wait for `testID="recalculate-cart"` and the text `"native calls"`.
    > 2. Interaction fragment `.argent/e2e/m3-d7-pricing.yaml` (no `launch:`; set the open flow as
    >    `executionPrerequisite`): wait for `testID="recalculate-cart"`, tap
    >    `testID="recalculate-cart"` twice (waiting for `"native calls"` after each tap), tap
    >    `testID="bump-quantities"`, and wait for `"native calls"`.
    >
    > Wait on elements, not on `idle: true`. If any tap records as brittle coordinates, replace it
    > with `tap: { id: ... }` using the element's `testID`. Do not write YAML from memory."

2. Open `/checkout`, start both profilers, replay the pricing fragment, and stop the React profiler
   **first**, then the native profiler:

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
    argent run profiler-cpu-query --mode call_tree --function_name computeTotals
    argent run profiler-stack-query --mode thread_breakdown
    ```

    Open `d7-baseline-react.md`, `d7-baseline-native.md`, and `d7-baseline-combined.md` (or the
    `"reportFile"` paths if you ran without `jq`) in your editor, and open `"traceFile"` from
    `native-profiler-stop` in Xcode Instruments (`open <traceFile>`) or
    [ui.perfetto.dev](https://ui.perfetto.dev). See `README.md` for all viewers.

3. Check these baseline numbers:
    - Native calls per update (`900 native calls` shown below the `Total` amount).
    - JS-thread time spent in `computeTotals`, `validateOrderItem`, `calculateLineItemPrice`,
      `getFeatureFlag`, and `NSDictionary` / `ReadableMap` marshaling.
    - `main` thread state (unlike D5, `main` is not blocked here).

### 2. Inspect the Slow Code

Read these three files:

- JS caller: `src/scenarios/checkout/checkout-screen.tsx` (`computeTotals`)
- TS bindings: `modules/pricing-engine/src/index.ts`
- Native module:
    - iOS: `modules/pricing-engine/ios/PricingEngineModule.swift`
    - Android:
      `modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt`

`computeTotals` loops over 300 cart items, making 3 synchronous JSI calls per item (900 total). Each
call passes the full `Product` object (descriptions, attributes, nested objects) across the boundary
and synchronously hops onto `rulesQueue.sync` (iOS) or the `PricingRules` executor (Android).

### 3. Replace the Loop with One Async Call and Flat Arrays

Replace the 900 synchronous per-item JSI calls with one batched `AsyncFunction("calculateCart")`
call passing flat numeric arrays (`prices`, `quantities`). Expo's `AsyncFunction` already runs on a
background queue by default (`expo.modules.AsyncFunctionQueue` on iOS, `Queues.DEFAULT` on Android),
so the loop runs off both the JS thread and the Main thread.

Update these four files:

1. **iOS native module (`modules/pricing-engine/ios/PricingEngineModule.swift`):** Add
   `AsyncFunction("calculateCart")` and `PricingRules.cart(prices:quantities:)` taking `[Double]`
   and `[Int]` and returning `["total": ..., "lines": ...]`.
2. **Android native module
   (`modules/pricing-engine/android/src/main/java/expo/modules/pricingengine/PricingEngineModule.kt`):**
   Add the same `AsyncFunction("calculateCart")` in Kotlin using primitive `DoubleArray` and
   `IntArray` parameters.
3. **TypeScript bindings (`modules/pricing-engine/src/index.ts`):** Add `CartTotals` and
   `calculateCart(prices: number[], quantities: number[]): Promise<CartTotals>`.
4. **JS caller (`src/scenarios/checkout/checkout-screen.tsx`):** Replace synchronous `computeTotals`
   with an async `useCartTotals` hook that calls `PricingEngine.calculateCart(...)` once per update
   and ignores stale responses.

For the exact before/after code and standalone `.diff` patches across all four files, see
[module-3-exercise-3-diff.md](./module-3-exercise-3-diff.md). To apply all patches at once:

```bash
git apply \
  exercises/diffs/module-3-exercise-3/01-ios-pricing-engine.diff \
  exercises/diffs/module-3-exercise-3/02-android-pricing-engine.diff \
  exercises/diffs/module-3-exercise-3/03-ts-bindings.diff \
  exercises/diffs/module-3-exercise-3/04-checkout-screen.diff
```

### 4. Rebuild, Replay, and Compare

1. Rebuild the native Expo dev build:

    ```bash
    # iOS simulator
    EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios

    # Android emulator
    EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android
    ```

2. Run the exact same flow under both profilers (stop React first, then Native):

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
    argent run profiler-cpu-query --mode call_tree --function_name computeTotals
    argent run profiler-stack-query --mode thread_breakdown
    ```

    Open `d7-after-react.md` and `d7-after-native.md` in your editor to inspect the post-fix numbers
    before reloading your baseline.

    After the fix `computeTotals` no longer exists, so the `call_tree` query prints
    `Function computeTotals not found in the CPU profile.` That is the expected result.

3. Reload your Exercise 3 baseline sessions and run the display commands (`profiler-load` restores a
   session into memory without printing a report):

    `profiler-load --mode list` lists React and native sessions separately. Their IDs are timestamps
    a few seconds apart, so pick the React and native pair that starts at the time of your baseline
    run.

    ```bash
    argent run profiler-load --mode list
    argent run profiler-load --mode load_react --session_id <baseline-react-session-id>
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d7-baseline-reloaded-react.md) | jq 'del(.report)'
    argent run profiler-cpu-query --mode call_tree --function_name computeTotals
    argent run profiler-load --mode load_native --session_id <baseline-native-session-id>
    argent run profiler-stack-query --mode thread_breakdown
    ```

    Compare:
    - Native calls per update (`900 → 1` shown below the `Total` amount).
    - JS-thread time and `call_tree` hotspots.
    - The displayed `Total` matches baseline.

## What to Verify

- [ ] After rebuilding and tapping **Recalculate** and **+1 all**, `/checkout` shows
      `1 native calls` instead of `900`.
- [ ] The displayed cart `Total` matches your baseline run.
- [ ] Comparing before and after profiles, the JS thread (`mqt_v_js` on Android,
      `com.facebook.react.runtime.JavaScript` on iOS) no longer shows per-item `NSDictionary` /
      `ReadableMap` marshaling spikes.

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-3/exercise-3/MANIFEST.md`](media/module-3/exercise-3/MANIFEST.md).

|                          | Before (`step/module-3-d5-sqlite-lock-contention`)                                                                                                                           | After (`solution/module-3`)                                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| iOS (Instruments)        | <img src="media/module-3/exercise-3/module-3-exercise-3-ios-before-instruments.png" alt="Instruments, JS thread with one CPU block per tap before the fix" width="380">      | <img src="media/module-3/exercise-3/module-3-exercise-3-ios-after-instruments.png" alt="Instruments, JS thread with short spikes after the fix" width="380">       |
| Android (Android Studio) | <img src="media/module-3/exercise-3/module-3-exercise-3-android-before-android-studio.png" alt="Android Studio, mqt_v_js with one block per tap before the fix" width="380"> | <img src="media/module-3/exercise-3/module-3-exercise-3-android-after-android-studio.png" alt="Android Studio, mqt_v_js without blocks after the fix" width="380"> |

Videos (left before, right after, aligned on the first **Recalculate** tap):
[iOS](media/module-3/exercise-3/module-3-exercise-3-ios-before-after.mp4),
[Android](media/module-3/exercise-3/module-3-exercise-3-android-before-after.mp4).

- Native calls per tap: 900 before, 1 after, on both platforms. Totals are the same before and after
  (`176381.27` after **Recalculate**, `247350.60` after **+1 all**).
- iOS, 10 × **Recalculate** (stats-line value): before median 157.65 ms, mean 155.45 ms, standard
  deviation 7.99 ms; after median 0.50 ms, mean 0.77 ms, standard deviation 0.59 ms.
- Android, 10 × **Recalculate**: before median 1596.65 ms, mean 1603.23 ms, standard deviation
  624.50 ms; after median 4.45 ms, mean 5.20 ms, standard deviation 2.20 ms.
- Profiles: before, four dense CPU blocks on the JS thread, one per tap (Android `mqt_v_js` Running
  3.46 s, 21.89 %); after, no blocks (Android `mqt_v_js` Running 1.1 s, 7.77 %).

## Checkpoint Branch

To inspect or switch to the full Module 3 solution (D5 + D7 fixed):

```bash
git switch solution/module-3
```
