# Module 3 Exercise 3 proof media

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

## Exercise 3 (D7)

Before `step/module-3-d5-sqlite-lock-contention` `dbfe7af`, after `solution/module-3` `fb61c8e`.
Guide steps: Setup 3-4 and Step 4 "What to Verify": open the D7 card, tap **Recalculate** three
times and **+1 all** once.

### `module-3-exercise-3-ios-before-after.mp4`

- Left "before (step D5 fix)", right "after (D7 fix)". 8.4 s. Both sides start 1.0 s before the
  first tap; aligned on the tap (touch marker / button press on **Recalculate**), not on the stats
  change, so the delay of the stats update stays visible.
- Before: `900 native calls · 235.4 ms` (initial), then `195.1 ms`, `242.4 ms`, `179.3 ms` after
  each Recalculate, then `Total 247350.60`, `900 native calls · 176.5 ms` after +1 all. The stats
  line changes about 0.33 s after the tap.
- After: `1 native calls · 0.4 ms` (initial), `1.5 ms`, `1.0 ms`, `1.5 ms`, then `Total 247350.60`,
  `1 native calls · 1.0 ms`. The stats line changes about 0.1 s after the tap.
- The ~160-240 ms hitch itself (frozen spinner) is not clearly visible at this size and frame rate;
  only the later stats update is visible.

### `module-3-exercise-3-android-before-after.mp4`

- Same layout, 10.5 s, aligned on the first Recalculate tap.
- Before: `900 native calls · 1435.1 ms` (initial), `1824.1 ms`, `1122.3 ms`, `1372.6 ms`, then
  `Total 247350.60`, `900 native calls · 1869.1 ms`. The first stats change comes about 2.0 s after
  the tap.
- After: `1 native calls · 2.8 ms` (initial), `18.8 ms`, `59.0 ms`, `31.4 ms`, then
  `Total 247350.60`, `1 native calls · 3.0 ms`. The first stats change comes about 0.57 s after the
  tap.

### `module-3-exercise-3-ios-before-instruments.png` / `module-3-exercise-3-ios-after-instruments.png`

Instruments, Threads scope, track filter `react.runtime.JavaScript`, app process expanded; crop
shows only the app process (before pid 93462, after pid 3919) and its
`com.facebook.react.runtime.JavaScript` thread, with the ruler stacked above. Before (trace 11.1 s):
four dense CPU blocks on the JS thread, one per tap (3 × Recalculate, 1 × +1 all). After (trace 10.1
s): only short isolated spikes, no blocks. Argent analyze before: JS-thread hotspots
`PricingRules.countFields(_:)` 141 ms and `JavaScriptValue.getAny()` 122 ms; neither appears in the
after report.

### `module-3-exercise-3-android-before-android-studio.png` / `module-3-exercise-3-android-after-android-studio.png`

Android Studio Profiler, whole trace, `mqt_v_js` selected, other tracks collapsed. Before (pid
13728, 15.8 s): four green running blocks on `mqt_v_js`, one per tap, and a `PricingRules` thread
with activity; `mqt_v_js` Running 3.46 s (21.89 %). After (pid 14713, 14.14 s): no blocks,
`mqt_v_js` Running 1.1 s (7.77 %); no `PricingRules` thread track in view. trace_processor
per-second `mqt_v_js` Running: before 669, 260, 559, 153, 521, 53, 359, 486 ms in seconds 3-10;
after 34-125 ms in every second.

## Measurements (10 × Recalculate, value read from the stats line after each tap)

| Case           | Values (ms)                                                                 | Median  | Mean    | SD     |
| -------------- | --------------------------------------------------------------------------- | ------- | ------- | ------ |
| iOS before     | 156.0, 153.1, 160.1, 161.6, 165.9, 163.2, 146.6, 145.1, 143.6, 159.3        | 157.65  | 155.45  | 7.99   |
| iOS after      | 1.3, 1.3, 0.9, 0.2, 0.3, 0.6, 0.3, 0.4, 0.4, 2.0                            | 0.50    | 0.77    | 0.59   |
| Android before | 865.3, 1552.3, 1402.3, 870.6, 900.5, 1688.6, 1641.0, 2122.3, 2605.1, 2384.3 | 1596.65 | 1603.23 | 624.50 |
| Android after  | 2.9, 3.3, 4.4, 4.5, 10.4, 4.3, 4.9, 4.2, 5.9, 7.2                           | 4.45    | 5.20    | 2.20   |

Native call count: 900 before, 1 after on every tap on both platforms. Total: 176381.27 before and
after Recalculate, 247350.60 before and after +1 all.
