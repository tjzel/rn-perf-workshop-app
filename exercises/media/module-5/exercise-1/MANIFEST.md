# Module 5 before/after proof media (Exercise 1)

Paths under `raw/` and `artifacts/` refer to the capture workspace; those files are not in this
repository.

All files come from the real app (Debug dev-client build, Metro bundle) on an iOS simulator (iPhone
17 Pro, headless) and an Android emulator (Pixel 9 AVD, arm64). No mockups; images are only cropped,
videos only trimmed, scaled and labelled.

## Refs

- BEFORE: `origin/module-5` at `25c9b35` (tip at capture time). The tip moved to `1fa773b` after the
  capture; that commit only adds a `sentry:export` script line to `package.json` (no app change).
  The ref named in the task (`8722e53`) differs from `25c9b35` only in `EXERCISE1.md`.
- Ex1 AFTER: local commit `9450861` = `25c9b35` + `git apply` of
  `exercises/diffs/module-5-exercise-1/01-d2-images-and-flattening.diff` (from `origin/main`).
  `02-d2-tuned-flatlist.diff` (Option A list benchmark) was not applied: the guide's fix step is
  Step 2; Option A is one of the Step 3 benchmark candidates. `npx tsc --noEmit` passed on the after
  commit.
- Builds: no rebuild. Reused the `origin/module-3` build at `cf342b7` (iOS `.app` and Android APK).
  `git diff cf342b7 25c9b35 -- modules ios android plugins app.config.ts package.json package-lock.json`
  is empty, and the patches change only `src/`. Copies are in `artifacts/proof-apps/module-5/` with
  `SOURCE.txt`.
- Metro was restarted with `--clear` after every ref switch; each switch was confirmed in the app
  (row view count).

## Flows (Argent e2e, replayed identically on both sides)

- iOS: `m5-catalog-open` + `m5-catalog-scroll` (7 flicks, 120 ms each).
- Android: the same steps without `launch:` (app relaunched with `adb am start` and the API URL
  extra). Same coordinates before and after.

## Files

| File                                                    | Guide step                    | What is visible (concrete values)                                                                                                                                                                                                                                         | How captured                                                                                                                                                                                                  |
| ------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `module-5-exercise-1-ios-before-after.mp4`              | Ex1 Step 1.3 / Step 4.1 video | Same 7-flick scroll of Catalog Feed (D2). Left before, right after the D2 fix. Both scroll; the after side reaches further in the list. No blank cells seen in 1 fps contact sheets on either side.                                                                       | `screen-recording-start` (trimStatic false, 15 s cap) during `m5-catalog-scroll`; aligned on first change in y 0.2 to 0.9 (before 1.80 s, after 2.27 s), start 1 s earlier; 540 px per side, 8.4 s.           |
| `module-5-exercise-1-android-before-after.mp4`          | same                          | Same scroll on Android. Both sides scroll; no visible difference in smoothness in the video.                                                                                                                                                                              | Same method; first change before 4.37 s, after 3.67 s; 11.6 s.                                                                                                                                                |
| `module-5-exercise-1-ios-before-instruments.png`        | Ex1 Step 1.5 (memory)         | Instruments Allocations, scroll inside the 20 s recording. Statistics: All Heap & Anonymous VM 889.84 MiB persistent, All Anonymous VM 520.94 MiB, VM: CG Raster Data 490.88 MiB (119 regions). Current Bytes graph rises during the scroll.                              | `xcrun xctrace record --template Allocations --attach <pid>` (20 s) during `m5-catalog-scroll`, opened in Instruments, window cropped to tracks + statistics.                                                 |
| `module-5-exercise-1-ios-after-instruments.png`         | Ex1 Step 2 result             | Same view after the fix: All Heap & Anonymous VM 404.64 MiB, All Anonymous VM 49.91 MiB, VM: CG Raster Data 28.75 MiB (115 regions).                                                                                                                                      | Same method, same session and simulator as the before trace.                                                                                                                                                  |
| `module-5-exercise-1-android-before-android-studio.png` | Ex1 Step 1.5 (memory)         | Android Studio Profiler, imported system trace, Display (Janky frames) and Process Memory (RSS) tracks. Swapped-Out grows during the scroll (track scale 256 MB); dense janky-frame row.                                                                                  | Argent `native-profiler-start/stop` (Perfetto) during `m5-catalog-scroll`; Profiler > Past Recordings > Import, process `com.swmansion.workshopops`; Threads section collapsed; cropped to the profiler area. |
| `module-5-exercise-1-android-after-android-studio.png`  | Ex1 Step 2 result             | Same view after the fix: Swapped-Out flat (scale 16 MB), Allocated scale 256 MB (before 512 MB), few janky frames.                                                                                                                                                        | Same method.                                                                                                                                                                                                  |
| `raw/`                                                  | —                             | Unaligned recordings (`*-raw.mp4`), all traces (`*.trace`, `*.pftrace`), Argent analysis reports (`*-analyze.md`). `ex1-ios-before-alloc-run1.trace` is a first Allocations pass on another simulator (its after counterpart lacked VM data and was replaced; see below). | —                                                                                                                                                                                                             |

## Measured values

Memory right after the last swipe of the scroll flow, 3 fresh launches each (open + scroll):

| Platform / metric         | Before readings        | Before median / mean / sd  | After readings         | After median / mean / sd    |
| ------------------------- | ---------------------- | -------------------------- | ---------------------- | --------------------------- |
| iOS `phys_footprint` (MB) | 478, 445, 489          | 478 / 470.7 / 22.9         | 449, 509, 516          | 509 / 491.3 / 36.8          |
| Android `TOTAL PSS` (KB)  | 977693, 961235, 964512 | 964512 / 967813.3 / 8711.5 | 591576, 611719, 603807 | 603807 / 602367.3 / 10148.4 |

Android before readings also had `TOTAL SWAP PSS` 61103 / 228860 / 110872 KB; after 485 KB each.
Single iOS readings at the end of the Allocations passes: before 480 MB, after 510 MB (iOS
`phys_footprint` did not drop with the fix in these runs, while the Allocations VM: CG Raster Data
did).

Other values:

- iOS native views in `catalog-row-174` (`native-find-views`): before 22 (10
  `RCTViewComponentView`), after 15 (3 `RCTViewComponentView`).
- Android RSS counters in the Ex1 traces: before `mem.rss` max 914.7 MB, `mem.swap` 18.8 → 337.5 MB;
  after `mem.rss` max 641.5 MB, `mem.swap` 18.8 MB flat.
- Android Ex1 jank (Argent analysis): before 35 janky frames (max 264 ms, sum 3,922 ms, median 108 /
  mean 112.1 / sd 51.8 ms); after 11 (max 50 ms, sum 365 ms, median 34 / mean 33.2 / sd 11.9 ms).
- iOS Ex1 hangs (Time Profiler pass): before 549 ms hang + 332 ms microhang; after 299, 1,391, 336,
  264 ms (the 1,391 ms hang ran 4 ms on the main thread, it was waiting). Not used as proof; the
  host was heavily loaded by other agents.
- Android per-thread CPU (Perfetto `sched`, whole trace): Ex1 scroll before main 5,797.6 ms,
  `glide-source` 2,602.2 ms (17.01 s trace); after main 4,239.5 ms (13.21 s trace).
