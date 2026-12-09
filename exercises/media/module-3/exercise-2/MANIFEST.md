# Module 3 Exercise 2 proof media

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

## Exercise 2 (D5)

Before `module-3`, after `step/module-3-d5-sqlite-lock-contention`. This set comes from a separate
pilot capture; the Android Studio images were cropped to 1400×880 from the top to remove an
unrelated "SDK not found" notification.

### `module-3-exercise-2-ios-before-after.mp4` / `module-3-exercise-2-android-before-after.mp4`

- Left "before", right "after". 540 px per side, labeled, both sides aligned on the tap.

### `module-3-exercise-2-ios-before-instruments.png` / `module-3-exercise-2-ios-after-instruments.png`

- Before: 6000 rows synced in 3151 ms; checkout waited 3048 ms. The Instruments Hangs track shows a
  Severe Hang (3048 ms).
- After: synced in 204 ms; checkout waited 4 ms. The Hangs track shows "No Data".

### `module-3-exercise-2-android-before-android-studio.png` / `module-3-exercise-2-android-after-android-studio.png`

- Before: 8000 rows synced in 13830 ms; checkout waited 13817 ms. Android Studio shows
  `OrderStore.readSession` 13.82 s wall / 745 µs CPU, under
  `monitor contention with owner SyncWorker`.
- After: synced in 4723 ms; checkout waited 8 ms. The longest main-thread event is 13.28 ms.
