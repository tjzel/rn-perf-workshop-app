# Module 6 Exercise 2 (D10) before/after proof

Paths under `raw/` and `artifacts/` refer to the capture workspace; those files are not in this
repository.

Code refs (app repository):

- BEFORE = `origin/module-6` at b38a0b7 (fetched 2026-12-08).
- AFTER iOS = b38a0b7 + local commit d3bf86f (cherry-pick of 0993661): removes `.runOnQueue(.main)`
  from `AsyncFunction("persistProductCache")` in
  `modules/order-storage/ios/OrderStorageModule.swift`.
- AFTER Android = d3bf86f + local commit 259c6c1 ("Run persistProductCache on a dedicated executor
  on Android"): `persistProductCache` takes a `Promise` and runs `ProductCacheWriter.persist` on
  `Executors.newSingleThreadExecutor` (thread name `ProductCacheWriter`), as `syncOrderHistory` does
  with `syncExecutor`. Patch: `module-6-d10-fix-android-executor.patch` (diff against d3bf86f). The
  iOS code is the same as in d3bf86f (see "iOS queue check" below).
- iOS apps: reused `artifacts/ios-app-m6/{before,after}/WorkshopOps.app` (built from 04a9030 and
  04a9030 + 0993661). `git diff 04a9030 b38a0b7` changes only `EXERCISE2.md` and `README.md`.
- Android APKs: BEFORE `artifacts/proof-apps/module-6/app-debug.apk` (b38a0b7), AFTER
  `artifacts/proof-apps/module-6-d10-fix-executor/app-debug.apk` (259c6c1, `assembleDebug`,
  arm64-v8a, `:order-storage:compileDebugKotlin` re-ran; `ERR_PRODUCT_CACHE` string present in
  `classes2.dex`). The d3bf86f APK stays in `artifacts/proof-apps/module-6-d10-fix/`.

Devices: iOS simulator "iPhone 17 Pro Agent 1" (this pass; "Agent 2" in the first pass), Android
emulator `Pixel_9_Agent_4`, both granted by simporter. Debug dev-client builds, Metro and the local
backend (API latency fixture 250 ms).

Trigger (exercise guide Steps 1 and 4.3): fresh app start (Android: cache file deleted before every
start), Diagnostics → payload `oversized` → Done → D10 → Catalog Feed; one `run-sequence`
(`settle: false`): tap row "Classic Bin 174", wait 4 s (iOS 3.5 s), Back, wait 1 s (iOS 0.7 s), tap
the same row. Every trial rewrote the cache file (iOS `Library/Caches/product-cache.json` 2,795,946
bytes; Android `cache/product-cache.json`, `run-as`, 2,473,131 bytes; mtime checked after each
trial).

## Files

### module-6-exercise-2-ios-before-after.mp4 (first pass, unchanged)

- Guide step: Step 1 (trigger) vs Step 4.3 (re-verify). Left BEFORE (b38a0b7), right AFTER
  (d3bf86f). 1080×1234, 7.47 s, 30 fps, H.264, no audio.
- Captured with `screen-recording-start` (`trimStatic: false`, 15 s), no profiler. Back → re-entry
  tap: 754 ms (before), 711 ms (after). Wait after first tap 3.5 s.
- Alignment: both sides start 1.0 s before the re-entry tap (tap time in the raw video derived from
  the `run-sequence` tap timestamps, offset taken from the first tap's touch marker): before 7.25 s,
  after 6.54 s.
- Visible: BEFORE, the Catalog Feed does not change from 6.30 s to 11.80 s of the raw video; the
  push animation and the loaded Product analytics appear 4.55 s after the re-entry tap. AFTER, the
  push starts 0.19 s after the tap and Product analytics is shown about 0.7 s after the tap.

### module-6-exercise-2-ios-before-instruments.png (first pass, unchanged)

- Guide step: Step 3.2 (raw trace in Xcode Instruments). BEFORE. Trace `raw/ios-before.trace`
  (session `native-profiler-20261208-192613`), View → Zoom to Fit, toolbar scope "Instruments", crop
  1396×274.
- Visible: Hangs track, lane "WorkshopOps (57741)" (the app under test) with a "Severe Hang" of 3.96
  s starting at 00:09.700. The short lane "SpringBoard (35532)" is the simulator's home screen
  process (a 341 ms microhang). Points of Interest is empty (no `ProductCacheWriter.persist`
  signpost in the trace).

### module-6-exercise-2-ios-after-instruments.png (this pass, replaced)

- Guide step: Step 4.3. AFTER (d3bf86f app). Trace `raw/ios-after.trace` (session
  `native-profiler-20261208-201847`, simulator "iPhone 17 Pro Agent 1", app pid 32421), same capture
  method, crop 1396×278 at 1×.
- Before profiling, `ps -A | grep WorkshopOps.app/WorkshopOps` listed only pid 32421 (no other
  agent's WorkshopOps on any simulator); the same check after the run listed only 32421.
- Visible: tracks Time Profiler, Points of Interest, Thermal State (Nominal), Hangs with "No Data":
  no hang lane for any process. The `potential-hangs` export (`raw/ios-after-hangs.xml`) has 0 rows.
- `native-profiler-analyze`: `static ProductCacheWriter.persist(_:)` 3686 ms on thread "WorkshopOps
  (0x8b954)" (not the Main Thread), chain
  `ProductCacheWriter.persist > closure #4 in OrderStorageModule.definition() > … AsyncFunctionDefinition.dispatchOnQueueUntilViewRegisters`,
  active 6.5-10.3 s; re-entry tap at 6.42 s from the trace start (tap timestamps of `run-sequence`
  minus `traceStartMs`). Back → re-entry tap 759 ms. Cache file mtime 21:19:00 (re-entry tap at
  21:18:57).

### module-6-exercise-2-android-before-after.mp4 (this pass, replaced)

- Guide step: Step 1 vs Step 4.3. Left BEFORE (b38a0b7 APK), right AFTER (259c6c1 APK, executor
  fix). 1080×1272, 6.97 s, 30 fps, H.264, no audio, 330 KB.
- Takes: `raw/android-before-raw-trial2.mp4` and `raw/android-after-executor-raw-trial1.mp4`
  (`screen-recording-start`, `trimStatic: false`, 17 s / 15 s, no profiler; wait 4 s after the first
  tap, Back, wait 1 s, tap the row; Back → re-entry tap 1053 ms in both).
- Alignment: on the re-entry touch marker (Android "show touches"), found by frame difference in the
  row area: before 5.70 s, after 7.60 s; each side starts 1.0 s earlier, so the touch is at 1.0 s.
- Visible: BEFORE, the Catalog Feed stays with the touch marker and Product analytics appears with
  content 1.40 s after the touch (settled at 1.63 s). AFTER, the push starts 0.47 s after the touch
  and the content is shown 0.77 s after the touch.

### module-6-exercise-2-android-before-android-studio.png (first pass, unchanged)

- Guide step: Step 3.2. BEFORE. `raw/android-before.pftrace` (session
  `native-profiler-20261208-195147`), Android Studio Profiler, process
  `com.swmansion.workshopops (pid: 3504)`, range 00:10.587-00:14.956, slice selected, crop 1318×810.
- Visible: main thread `ion.workshopops` has the slice `ProductCacheWriter.persist`
  00:10.650-00:12.342, 1.69 s, with no `Choreographer#doFrame` during it.

### module-6-exercise-2-android-after-android-studio.png (this pass, replaced)

- Guide step: Step 4.3. AFTER (259c6c1). `raw/android-after-executor.pftrace` (session
  `native-profiler-20261208-202113`) opened in Android Studio (Quail 2 2026.1.2 Patch 1) by opening
  the file from a project folder; process `com.swmansion.workshopops (pid: 3529)`; range
  00:07.361-00:09.470; thread `ProductCacheWri` dragged to the top of the thread list; RenderThread
  track collapsed; slice selected; crop of the profiler area 1318×810.
- Visible: thread `ProductCacheWri…` (top) with `ProductCacheWriter.persist` 00:07.599-00:08.966,
  1.37 s; directly below, main thread `ion.workshopops` runs `Choreographer#doFrame` slices (frames
  of the push) during the first ~0.7 s of `persist` and is otherwise idle (dimmed because the slice
  is selected).
- Trace Processor on the same file (time base differs from Android Studio by 0.116 s): persist
  1367.3 ms on tid 3876 `ProductCacheWri`, starts 107 ms after the re-entry `MotionEvent DOWN`
  (7.608 s); main thread during persist: Running 220.3 ms, Sleeping 1037.1 ms, 56
  `Choreographer#doFrame`, longest 187.3 ms; API request thread `alhost:8082/...` first runs 29 ms
  after persist starts.

### module-6-d10-fix-android-executor.patch

`git format-patch` of commit 259c6c1 on top of d3bf86f (Android `OrderStorageModule.kt` only).

## Android: where the product request waited with d3bf86f (verified)

The d3bf86f fix moved `persist` off the main thread onto Expo's module queue, and the product
content appeared later than before. The trace and the source show why: the product `fetch` is queued
on the same single thread as `persist`.

Source (expo-modules-core 58.2.1, expo 58.1.1, `node_modules` of the worktree):

1. `expo-modules-core/android/src/main/java/expo/modules/kotlin/AppContext.kt` lines 70-73: one
   `HandlerThread("expo.modules.AsyncFunctionQueue")` as a coroutine dispatcher; lines 84-91:
   `modulesQueue`, "A queue used to dispatch all async methods that are called via JSI."
2. `.../kotlin/functions/BaseAsyncFunctionComponent.kt` line 21: default queue `Queues.DEFAULT`;
   `.../kotlin/functions/AsyncFunctionComponent.kt` lines 59-64:
   `Queues.DEFAULT -> appContext.modulesQueue.launch { block() }`.
3. `expo/src/winter/runtime.native.ts` lines 35-46: unless `EXPO_PUBLIC_USE_RN_FETCH` is set,
   `install('fetch', () => require('./fetch').fetch)`, i.e. the global `fetch` is `expo/fetch`.
4. `expo/android/src/main/java/expo/modules/fetch/ExpoFetchModule.kt` line 141:
   `AsyncFunction("start")` with no `runOnQueue`, so it runs on `modulesQueue`; line 147 calls
   `request.start(...)`, which calls OkHttp `enqueue` (`NativeRequest.kt` line 63).
   `AsyncFunction("text")` (line 121, used by `Response.json()`,
   `expo/src/winter/fetch/FetchResponse.ts` lines 397-399) is on the same queue.
5. App: `src/scenarios/catalog/product-detail-screen.tsx` line 55 calls `persistIfStale()` (which
   calls `OrderStorage.persistProductCache`, `src/scenarios/catalog/product-cache.ts` line 37) and
   line 57 calls `fetchProductDetail` → `fetch` (`src/lib/api.ts` line 82) in the same effect, so
   `persistProductCache` is posted to the queue first and `start` waits behind it (FIFO, one
   thread).

Trace (`raw/android-after-d3bf86f.pftrace`, table in `raw/android-after-d3bf86f-queue-evidence.md`):
`ProductCacheWriter.persist` runs 11.883-13.903 s on `expo.modules.AsyncFunctionQueue` (tid 10923);
the JS thread runs 67.2 ms of those 2025 ms; the `OkHttp Dispatcher` thread of `expo/fetch`
(tid 11217) is not scheduled at all during `persist`; the queue thread runs 8 ms more and sleeps at
13.9115 s; `OkHttp Dispatcher` first runs at 13.9116 s; the JS thread records "monitor contention
with owner expo.modules.AsyncFunctionQueue (10923) at MessageQueue.enqueueMessageLegacy" at 13.910
s; the product screen mounts its views at 14.75 s. With the executor build the OkHttp thread for
`http://localhost:8082/...` runs 20-31 ms after `persist` starts, during `persist` (3 of 3 traces).
There is no Java stack sample of the call itself; the conclusion rests on the queue code above and
the thread timing.

## iOS queue check

iOS does not have the same sharing with `fetch`. The default async queue is also one serial queue
(`expo-modules-core/ios/Core/Functions/AsyncFunctionDefinition.swift` line 20:
`DispatchQueue(label: "expo.modules.AsyncFunctionQueue", qos: .userInitiated)`, used at line 142
when no queue is set), but `expo/ios/Expo/Fetch/ExpoFetchModule.swift` line 8 creates
`fetchRequestQueue` and runs `start` (lines 103-118), `text` (85-95), `arrayBuffer`, streaming and
`cancel` with `.runOnQueue(fetchRequestQueue)`. So `persist` on the default queue does not delay
`fetch` on iOS; it would delay other default-queue `AsyncFunction`s of any Expo module during the
~3.7 s. iOS kept d3bf86f. The iOS video (content ~0.7 s after the tap) agrees.

## Measured values

Android, 3 recorded trials per build (no profiler), times from the re-entry touch marker (show
touches) in the video, 30 fps. "push" = first frame where the area below the header changes by more
than 1500 px (270 px wide scale) against the touch frame; "content" = first frame within 600 px of
the final product screen.

| Android video       | BEFORE (b38a0b7) trials | median | mean  | sd    | AFTER (259c6c1) trials | median | mean  | sd    |
| ------------------- | ----------------------- | ------ | ----- | ----- | ---------------------- | ------ | ----- | ----- |
| touch → push (s)    | 1.467, 1.400, 1.400     | 1.400  | 1.422 | 0.038 | 0.467, 0.433, 0.400    | 0.433  | 0.433 | 0.033 |
| touch → content (s) | 1.633, 1.633, 1.600     | 1.633  | 1.622 | 0.019 | 0.767, 0.700, 0.800    | 0.767  | 0.756 | 0.051 |

BEFORE shows the new screen already with content (the push is frozen until `persist` ends); AFTER
shows the push animation first and the content about 0.3 s later. For comparison, the d3bf86f build
of the first pass: touch → content 6.44 and 4.37 s (2 takes, different detection by hand).

Android, 3 profiled trials per build (separate runs), Trace Processor
(`raw/android-after-executor-analyze.md`):

| Android trace                        | BEFORE trials         | median | mean   | sd    | AFTER trials           | median | mean   | sd   |
| ------------------------------------ | --------------------- | ------ | ------ | ----- | ---------------------- | ------ | ------ | ---- |
| `ProductCacheWriter.persist` (ms)    | 1274.1, 1115.4, 989.4 | 1115.4 | 1126.3 | 142.7 | 1367.3, 1285.8, 1324.7 | 1324.7 | 1325.9 | 40.8 |
| thread                               | main                  |        |        |       | `ProductCacheWri`      |        |        |      |
| main-thread frames during persist    | 0, 0, 0               | 0      | 0      | 0     | 56, 58, 54             | 56     | 56     | 2.0  |
| longest main doFrame in persist (ms) | -                     |        |        |       | 187.3, 127.0, 130.3    | 130.3  | 148.2  | 33.9 |

iOS (this pass, one profiled pass AFTER): no hang in any process of the trace (the `potential-hangs`
table export has 0 rows); `static ProductCacheWriter.persist(_:)` 3686 ms (3686 samples) on thread
"WorkshopOps (0x8b954)" of pid 32421 (the app under test), not the Main Thread, active 6.5-10.3 s
from the trace start; re-entry tap at 6.42 s. iOS BEFORE (first pass): Severe Hang 3959 ms.

| Value (first pass unless noted)          | Before                 | After                                 |
| ---------------------------------------- | ---------------------- | ------------------------------------- |
| iOS hang, app process                    | Severe Hang 3959 ms    | none (both passes)                    |
| iOS persist thread / duration            | Main Thread (see note) | background, 3929 ms; 3686 ms (pass 2) |
| iOS video: re-entry tap → screen changes | 4.55 s                 | 0.19 s (push), ~0.7 s content         |

Note: in the BEFORE iOS trace the exported CPU samples of the app were not symbolicated, so
`native-profiler-analyze` listed the hang without a function. The attribution to
`ProductCacheWriter.persist` on the main thread for this build comes from the earlier capture
(previous iOS-only capture, 3 trials, in the repository history of this manifest) and the fact that
the only code change between the builds is the queue of `persistProductCache`.

## Files kept from the previous iOS capture

These files were captured on 04a9030 (the BEFORE build of the previous iOS-only capture) on an iOS
simulator ("iPhone 17 Pro Agent 1") with a Debug dev-client build.

### module-6-exercise-2-product-analytics-header-badge.png

- Guide / step: Exercise 2, Step 3.4 (loud but cheap signals).
- What is visible: Product analytics for "Classic Bin 174" (Okto · 13 Mar 2028 at 08:00) with the
  red unread badge in the header (shows `5`; the value changes every ~400 ms), the series chips
  `views` / `orders` / `conversion`, the chart with "1500 points" (two polylines), the slider, and
  the bottom sheet "Selected point: 13 Mar 2028 at 08:00: 136 views · 16 orders · 2.23%".
- Look for: the header badge is the source of the `[HeaderBadge]` warnings; it is not the freeze.
- Captured with the Argent `screenshot` tool (scale 0.5), first open of the screen (no re-entry).

### module-6-exercise-2-before-log-registry-headerbadge.md

- Guide / step: Exercise 2, Step 1.2 / 3.4 (`debugger-log-registry`).
- Content: 68 of 69 log lines are
  `[HeaderBadge] re-rendered with unread=N; badge layout recalculated` warnings, one every ~400 ms
  (`setInterval(..., 400)` in `src/scenarios/catalog/header-badge.tsx`). No log line marks the
  `persistProductCache` call.
- Captured with `debugger-connect` + `debugger-log-registry` (`tail: 12`), about 28 s after opening
  the screen.

## Raw files (`raw/`)

- iOS: `ios-{before,after}.trace`, `ios-{before,after}-hangs.xml`, `ios-{before,after}-analyze.md`,
  `ios-{before,after}-raw.mp4`. `ios-after.*` trace/hangs/analyze are from this pass (session
  `native-profiler-20261208-201847`); `ios-after-raw.mp4` is from the first pass (same build).
- Android BEFORE: `android-before.pftrace` (first pass, used for the BEFORE Android Studio image),
  `android-before-analyze.md`, `android-before-raw.mp4`, `android-before-raw-take1.mp4` (first
  pass), `android-before-raw-trial{1,2,3}.mp4` (this pass).
- Android AFTER (executor): `android-after-executor.pftrace` (session
  `native-profiler-20261208-202113`, AFTER trial 1), `android-after-executor-analyze.md`,
  `android-after-executor-raw-trial{1,2,3}.mp4`.
- Android d3bf86f: `android-after-d3bf86f.pftrace`, `android-after-d3bf86f-queue-evidence.md`,
  `android-after-d3bf86f-raw.mp4`, `android-after-d3bf86f-raw-take1.mp4`.
