# Module 3 Exercise 1 proof media

Paths under `raw/` and `artifacts/` refer to the capture workspace; those files are not in this
repository.

All media come from the real Workshop Ops app (Debug dev-client build) on an iOS simulator (iPhone
17 Pro Agent 1, iOS 26.5) and an Android emulator (Pixel_9_Agent_1). Metro and the local backend ran
from a private worktree. The host machine was under heavy load from other agents during the whole
session (load average 30-130), so absolute timings, mainly on Android, are much higher than on an
idle machine.

## Refs and builds

| Ref                                              | Commit used | App used                                                                                                     |
| ------------------------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `origin/module-3`                                | `08884a0`   | saved iOS app and APK built from `cf342b7`; native diff `cf342b7..08884a0` is one `package.json` script line |
| `origin/step/module-3-d5-sqlite-lock-contention` | `dbfe7af`   | saved iOS app and APK built from `88c9813`; native diff `88c9813..dbfe7af` is the same `package.json` line   |
| `origin/solution/module-3`                       | `fb61c8e`   | new build from `9720781` (iOS app + APK); `9720781..fb61c8e` changes only `EXERCISE*.md` and `package.json`  |

The refs were force-updated by someone else while the solution build ran (`08154ad`, `519914d`,
`9720781` at the start). The newer tips differ from the old ones only in `EXERCISE1-3.md` and one
`package.json` script entry (`sentry:export`), so the JS and native code shown is the same.

Video format: 540 px per side, `hstack`, label bars rendered with Pillow, H.264, no audio. Screen
recordings: Argent `screen-recording-start` with `trimStatic: false`, separate pass without the
profiler. Profiles: Argent `native-profiler-start` / `-stop` / `-analyze` in a separate pass. Raw
recordings, traces and analyze output are in `raw/`.

## Exercise 1 (D6, no fix, ref `module-3` `08884a0`)

Guide steps: Step 1 (tap **Main-thread stall**, scroll a little) and Step 2 (tap **JS stall**,
scroll a little), screen `/checkout` opened through the D6 card. The scroll was done as a small
pull-down drag (content pulled down from the top), so the thread indicators stay visible.

### `module-3-exercise-1-ios-main-vs-js-stall.mp4`

- Left "main-thread stall", right "JS stall". 8.3 s. Both sides start 1.0 s before the first frame
  that reacts to the tap (left: `Sync: fetching 6000 orders` line; right: `running` line).
- Left: the pull-down drag moves the content once, then the whole screen freezes, both thread
  spinners stop, for about 4 s, until `Sync: synced 6000 rows in 4175 ms` and
  `Checkout: session ok (6000 orders), waited 4164 ms` appear.
- Right: the blue UI-thread spinner keeps turning and the content follows three pull-down drags
  while the red JS-thread spinner stops, then `JS busy 3000 ms, checksum 816659718` appears.

### `module-3-exercise-1-android-main-vs-js-stall.mp4`

- Left "main-thread stall", right "JS stall". 15.0 s, both sides start 1.0 s before the first
  reacting frame.
- Left: the screen and both spinners freeze for the whole clip; at about 11.5 s after the tap the
  system dialog `Workshop Ops isn't responding` (Close app / Wait) appears. The end of the stall is
  not in the clip: this stall lasted 49166 ms (`Sync: synced 8000 rows in 49166 ms`,
  `waited 48903 ms`) under the machine load. A second attempt also took 46779 / 46578 ms.
- Right: the UI-thread spinner keeps turning and the content follows the pull-down drags while the
  JS-thread spinner stops, then `JS busy 3000 ms, checksum 614056685` appears; the rest of the right
  side is the idle screen.
- Recording limit for the left source clip was 25 s instead of 15 s to try to catch the end of the
  stall; the composed video is 15 s.

### `module-3-exercise-1-ios-main-stall-instruments.png`

Xcode Instruments, Threads scope, track filter `65333` (the app's pid), process expanded; crop shows
only the WorkshopOps (65333) process and its threads, plus the ruler (ruler strip stacked above the
track crop). Trace `raw/ex1-ios-main-stall.trace` (19.9 s, profiled pass with on-screen
`waited 7115 ms`, `synced 6000 rows in 7167 ms`). Visible: a `Severe Hang` on the process Hangs lane
from about 8.7 s to the end of the trace; the Main Thread has no CPU samples from the hang start;
the worker thread `0x4b7fb` is busy during the hang (Argent analyze:
`closure #1 in closure #2 in OrderStorageModule.definition()`, 1733 ms, "During Hang: Yes"). Argent
analyze lists the hang as `Severe Hang 00:08.724, 11163ms`. No CPU samples are recorded for any
thread after about 11.8 s.

### `module-3-exercise-1-ios-js-stall-instruments.png`

Same view for `raw/ex1-ios-js-stall.trace` (9.4 s). No Hangs lane exists for the process (no hang
recorded; the Hangs instrument does not list any WorkshopOps process in this trace). The
`com.facebook.react.runtime.JavaScript` thread is fully busy for about 3 s while the Main Thread
keeps running. Argent analyze: no UI hangs; top hotspot on the JS thread 3155 ms (66.25 %).

### `module-3-exercise-1-android-main-stall-android-studio.png`

Android Studio Profiler (Past Recordings, Import recording, process `com.swmansion.workshopops` pid
12329), trace `raw/ex1-android-main-stall.pftrace` (1.48 min). The main thread (`ion.workshopops`)
shows `OrderStore.readSession` → `monitor contention with owner SyncWorker (12829)` →
`Lock contention on a monitor lock (owner tid: 12829)` with no other main-thread work under it;
RenderThread and GPU completion are empty for the same span. Selected slice
`OrderStore.readSession`: start 00:08.570, wall duration 1.2 min, CPU duration 4.67 ms. On-screen
value of this pass: `waited 72032 ms`, `synced 8000 rows in 72291 ms`.

### `module-3-exercise-1-android-js-stall-android-studio.png`

Same tool, trace `raw/ex1-android-js-stall.pftrace` (58.4 s), view zoomed to 00:02.746-00:10.160,
thread `mqt_v_js` selected, other tracks collapsed. The main thread shows continuous frame work
(Choreographer/traversal slices) across the window. `mqt_v_js` states in this window: Running 3.27 s
(44.15 %), Runnable 2.27 s (30.59 %), Sleeping 1.87 s (25.26 %). Per-second trace_processor query on
the same trace: `mqt_v_js` Running+Runnable 1130, 1076, 1006, 995 ms per second in seconds 4-7 of
the trace. The JS-thread band in the screenshot is visually weak; the state table carries the
evidence.
