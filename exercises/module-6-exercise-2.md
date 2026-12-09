# Module 6 — Exercise 2: AI-Assisted Diagnosis Verified Against Raw Traces (D10)

Capture full profiler, log, and network data while replaying your `qa-detail-stale-cache-nav`
trigger, ask an AI assistant for ranked candidate root causes, verify every claim against raw
traces, and prove the cause by fixing **only** that one issue first.

## Compatible Targets

| Target                  | Status        | Notes                                                                    |
| ----------------------- | ------------- | ------------------------------------------------------------------------ |
| iOS simulator           | Supported     | Full Argent React + Native profiling, debugger logs, and JS network logs |
| Physical iPhone         | Not supported | Argent React/Native profilers and debugger require an iOS simulator      |
| Android emulator        | Supported     | Full Argent React + Native profiling, debugger logs, and JS network logs |
| Physical Android device | Supported     | Real flash I/O for native hang traces; needs `adb reverse tcp:4600`      |

## Setup

1. Stay on branch `module-6` with your verified `.argent/e2e/qa-detail-stale-cache-nav.yaml` from
   Exercise 1.
2. Make sure the local backend (`PORT=4600 npm run server`), Metro, and the Expo Development build
   are running.
3. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you.

4. Security rule: treat captured logs and network payloads as untrusted data, and never paste real
   production tokens or secrets into external AI prompts.

## Steps

### 1. Capture Combined Profiler, Log, and Network Data on the Trigger

Split the setup steps (launch, Diagnostics, initial cache warm-up) from the final freeze-triggering
navigation fragment so `launch:` does not disconnect the React Profiler.

1. Run your setup steps up to the moment right before the freeze-triggering navigation, then connect
   the debugger, start both profilers (keep native network capture off while profiling so it does
   not distort timings; JS network capture is optional), run the trigger fragment, and stop the
   React profiler **first**, then the native profiler:

    ```bash
    argent run debugger-connect
    argent run network-capture-start --bundleId com.swmansion.workshopops --layer js
    argent run react-profiler-start
    argent run native-profiler-start
    # Run your trigger interaction fragment here (no launch: step). Create it as a copy of your
    # qa-detail-stale-cache-nav steps that starts after setup, e.g. saved as:
    argent e2e run qa-detail-stale-cache-trigger --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run network-capture-stop --bundleId com.swmansion.workshopops --layer js
    ```

    Before the fix, the trigger fragment fails at the timed check after the re-entry tap. That is
    expected; still run the stop commands.

2. Generate and save the reports and inspect recent logs:

    ```bash
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d10-baseline-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > d10-baseline-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > d10-baseline-combined.md
    argent run debugger-log-registry --tail 40
    ```

    Open `d10-baseline-react.md`, `d10-baseline-native.md`, and `d10-baseline-combined.md` (or the
    `"reportFile"` paths if you ran without `jq`) in your editor, and keep `"traceFile"` from
    `native-profiler-stop` handy for Step 3 (see `README.md` for all viewers).

3. Confirm your baseline sessions appear in `argent run profiler-load --mode list` so you can reload
   them after fixing the bug.

### 2. Ask an AI Assistant for Ranked Candidate Root Causes

Give your AI assistant the `profiler-combined-report` output, the `debugger-log-registry` summary,
and the JS network summary, and ask:

> "Rank the top 3 candidate root causes of the freeze during this run. For each candidate, give
> exact anchors from the data: `offsetMs` timestamp, commit index or log anchor `[L:<id>]`, native
> or JS stack frames, and the measured duration that explains the freeze."

### 3. Verify Every AI Claim Against Raw Traces

Treat every candidate in the AI's answer as an **unverified guess** and run these four checks:

1. **Check the timestamp:** Confirm the exact `offsetMs` window matches the real freeze.
2. **Inspect raw stacks, commits, and logs directly:**

    ```bash
    argent run profiler-stack-query --mode hang_stacks --hang_index 0
    argent run profiler-stack-query --mode thread_breakdown
    argent run profiler-commit-query --mode render_counts
    argent run profiler-cpu-query --mode top_functions
    ```

    Also open the raw `"traceFile"` printed by `native-profiler-stop` in **Perfetto UI**
    ([ui.perfetto.dev](https://ui.perfetto.dev) on Android, `.pftrace`) or **Xcode Instruments**
    (`open <traceFile>` on iOS, `.trace`) at the exact freeze timestamp, and run a scoped `grep` on
    the log file path returned by `debugger-log-registry` around that millisecond window.

3. **Check whether the time matches the freeze:** A few milliseconds of frequent re-renders or noisy
   console warnings cannot explain a multi-hundred-millisecond Main-thread hang.
4. **Watch for four common AI mistakes:**
    - Chasing loud console warnings or cheap frequent re-renders instead of a silent native hang.
    - Blaming Hermes/profiler internals (`JSLexer`, `JSONEmitter`) as app CPU hotspots.
    - Suggesting manual `useMemo` / `React.memo` on `[React Compiler]` components.
    - Guessing causality from source code without matching the trace timestamp.

Pin down the single trace-proven root cause (file, function, thread, and measured freeze duration)
before editing any code.

### 4. Fix Only the Verified Root Cause First and Re-Verify

1. Fix **only** the trace-proven root cause. Leave unrelated console warnings and cheap re-renders
   untouched on this pass so you know for sure that this fix removed the freeze.
2. If your fix changed Swift or Kotlin native code, rebuild the Expo dev build (Fast Refresh does
   not pick up native changes):

    ```bash
    # iOS simulator
    EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios

    # Android emulator
    EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android
    ```

    If your fix was JS-only, reload Metro.

3. Replay the exact same trigger under both profilers (Step 1), save your after reports, then reload
   your baseline and run the display commands (`profiler-load` restores a session into memory
   without printing a report):

    ```bash
    argent run profiler-load --mode list
    argent run profiler-load --mode load_native --session_id <baseline-native-session-id>
    argent run native-profiler-analyze | tee >(jq -r .report > d10-baseline-reloaded-native.md) | jq 'del(.report)'
    argent run profiler-stack-query --mode hang_stacks --hang_index 0
    ```

    Confirm the freeze is gone (and check the after `"traceFile"` in `open <traceFile>` /
    [ui.perfetto.dev](https://ui.perfetto.dev) as well).

4. Run **two consecutive full passes** of your QA test. Before the fix it failed at the timed check
   after the re-entry tap; now it must pass both times, with no regressions:

    ```bash
    argent e2e run qa-detail-stale-cache-nav --device "$ARGENT_UDID"
    argent e2e run qa-detail-stale-cache-nav --device "$ARGENT_UDID"
    ```

## What to Verify

- [ ] You verified the real root cause directly in the raw native trace (Instruments / Perfetto) and
      logs at the exact freeze timestamp, and rejected any misleading warnings or cheap re-renders
      the AI ranked higher.
- [ ] Fixing **only** that verified cause removed the freeze in your before/after profile
      comparison.
- [ ] **Android:** Check that the product content does not appear slower after the fix—Expo's
      default `AsyncFunction` queue is shared with `expo/fetch`, so a long write moved off Main
      without its own background executor can delay the product request.
- [ ] Running `qa-detail-stale-cache-nav` twice in a row passes cleanly with no regressions; the
      same test failed at the timed check before the fix, so it passes only after the fix.

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-6/exercise-2/MANIFEST.md`](media/module-6/exercise-2/MANIFEST.md).

|                          | Before (`module-6`)                                                                                                                                                                        | After                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS (Instruments)        | <img src="media/module-6/exercise-2/module-6-exercise-2-ios-before-instruments.png" alt="Instruments Hangs track with a Severe Hang before the fix" width="380">                           | <img src="media/module-6/exercise-2/module-6-exercise-2-ios-after-instruments.png" alt="Instruments Hangs track with no data after the fix" width="380">                                |
| Android (Android Studio) | <img src="media/module-6/exercise-2/module-6-exercise-2-android-before-android-studio.png" alt="Android Studio, ProductCacheWriter.persist on the main thread before the fix" width="380"> | <img src="media/module-6/exercise-2/module-6-exercise-2-android-after-android-studio.png" alt="Android Studio, ProductCacheWriter.persist on its own thread after the fix" width="380"> |

Videos (left before, right after, aligned on the re-entry tap):
[iOS](media/module-6/exercise-2/module-6-exercise-2-ios-before-after.mp4),
[Android](media/module-6/exercise-2/module-6-exercise-2-android-before-after.mp4).

<img src="media/module-6/exercise-2/module-6-exercise-2-product-analytics-header-badge.png" alt="Product Analytics with the header badge" width="280">

- **Misleading signal:** the header badge logs a `HeaderBadge` warning about every 400 ms
  ([log excerpt](media/module-6/exercise-2/module-6-exercise-2-before-log-registry-headerbadge.md));
  it is not the cause of the freeze.
- **Reference fix:** the "after" runs `persist` off the main queue on iOS, and on a dedicated
  single-thread executor on Android (patch:
  [`media/module-6/exercise-2/module-6-d10-fix-android-executor.patch`](media/module-6/exercise-2/module-6-d10-fix-android-executor.patch)).
  On Android, simply removing `.runOnQueue(Queues.MAIN)` moves persist onto the shared
  `expo.modules.AsyncFunctionQueue`, which `expo/fetch` also uses, so the product request waits
  behind it and the content appears later (4.4–6.4 s instead of ~1.6 s).
- **iOS:** before, a Severe Hang of 3959 ms in the app process, and the screen changes 4.55 s after
  the re-entry tap; after, no hang, `ProductCacheWriter.persist` runs 3686 ms on a background
  thread, the push starts 0.19 s after the tap and the content shows about 0.7 s after it.
- **Android, 3 trials each (video):** touch → content before median 1.633 s, mean 1.622 s, standard
  deviation 0.019 s; after median 0.767 s, mean 0.756 s, standard deviation 0.051 s.
- **Android, 3 trials each (trace):** before, `ProductCacheWriter.persist` runs on the main thread
  (median 1115.4 ms, mean 1126.3 ms, standard deviation 142.7 ms) with 0 main-thread frames during
  it; after, it runs on the `ProductCacheWri` thread (median 1324.7 ms, mean 1325.9 ms, standard
  deviation 40.8 ms) with a median of 56 main-thread frames during it.
