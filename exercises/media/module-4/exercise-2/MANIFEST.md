# Module 4 Exercises 1–2: D3 on Live Search & Filter (`/search`), before vs after

Paths under `raw/` and `artifacts/` refer to the capture workspace; those files are not in this
repository.

Code: neither `origin/module-4` (`b86b2a2`) nor `origin/solution/module-4` (`4dad0ec`) nor
`origin/step/module-4-d4-compiler-bailout-effect` (`f9013c5`) contained the heavier `filterAndSort`
from `main` `6e185b7`. The patch `d3-lighter/filterAndSort.patch` was applied as local commits
(detached, not pushed): before = `615786f` (module-4), after = `33f236b` (solution/module-4), D4
step = `37756fd` (not captured). `filterAndSort` and helpers are byte-identical to `6e185b7` on all
three. Native binaries: `proof-apps/module-5` (built from `cf342b7`, native code identical to all
three refs). iOS: iPhone 17 Pro Agent 4 simulator; Android: Pixel_9_Agent_3 emulator. Metro
restarted per ref. Machine load average 40 to 88 on 14 cores during capture.

| File                                                      | Guide step                            | Ref                             | What is visible                                                                                                                                                                                                                                                                                                                                                                                                                                                         | How captured                                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `module-4-exercise-2-ios-before-devtools-performance.png` | Ex 1 / Ex 2 step 3 (profile, compare) | before `615786f`                | React Native DevTools Performance panel, React tracks on. `Scheduler ⚛` Blocking lane: one long `Render` per batch of keystrokes (first `Render` 341.05 ms, stack `search-dashboard-screen.tsx:131` = `onChangeText`), `Remaining Effects` block, second `Render` 195.35 ms (stack line 211, `SummaryStrip`). Transition lane empty. `Components ⚛` track shows the whole `SearchScreen` > `ResultsList` subtree rendering inside the Blocking render.                  | Headless Chrome with the Metro-served DevTools frontend, driven by Argent over CDP; record, type `drill 4 pro` on the simulator, stop, zoom to the typing window, crop to the tracks.  |
| `module-4-exercise-2-ios-after-devtools-performance.png`  | Ex 2 step 3                           | after `33f236b`                 | Blocking lane: only short `Event: change` slices per keystroke (4.82 ms measured on one). Transition lane: 8 consecutive `Interrupted Render` blocks (first 152.62 ms), each cut by the next keystroke, then 2 completed `Render` blocks after typing stops. JS thread (`Thread 428992`) still busy across the typing window.                                                                                                                                           | Same as above.                                                                                                                                                                         |
| `module-4-exercise-2-ios-before-after.mp4`                | Ex 2 step 3 (visible result)          | left `615786f`, right `33f236b` | Typing `drill 4 pro` at 150 ms per key, aligned on the first text change. Left: results and summary trail the text, no pending label, blue UI spinner stops for about 0.6 s. Right: `Updating…` label under the count while results lag, blue UI spinner keeps turning. In both, the red JS spinner stands still about 1.5 s: the improvement is in the blue spinner, input responsiveness and the `Updating…` state, not in the red spinner. 5.4 s, 1080x1234, 129 KB. | Argent `screen-recording-start` (`trimStatic: false`) + `keyboard` (`delayMs: 150`), runs `raw/ios-before-1.mp4` and `raw/ios-after-1.mp4` (median runs), `hstack` with Pillow labels. |
| `module-4-exercise-2-android-before-after.mp4`            | Ex 2 step 3                           | left `615786f`, right `33f236b` | Same comparison on Android; right side shows `Updating…`. The red JS spinner stops in both (before 2,133 ms, after 2,067 ms in the typing window). 8.0 s, 1080x1272, 138 KB.                                                                                                                                                                                                                                                                                            | One Argent `keyboard` call per key; clip starts 1.0 s before the first text change. Single run per side.                                                                               |

Spinner stillness (longest interval in which the spinner region did not change, 30 fps decode,
script `still.py`):

| Platform               | Side   | Runs          | Blue UI spinner longest still (ms) | Red JS spinner longest still (ms)                   |
| ---------------------- | ------ | ------------- | ---------------------------------- | --------------------------------------------------- |
| iOS                    | before | 600, 600, 500 | median 600, mean 566.7, sd 57.7    | 1533, 1567, 1400: median 1533, mean 1500, sd 88.3   |
| iOS                    | after  | 133, 100, 167 | median 133, mean 133.3, sd 33.5    | 1600, 1667, 767: median 1600, mean 1344.7, sd 501.4 |
| Android (0–9 s window) | before | 1 run         | 933                                | 2133                                                |
| Android (0–9 s window) | after  | 1 run         | 367                                | 2067                                                |

The Android emulator screen recording drops frames under load (UI spinner shows 200 to 300 ms stills
even when idle), so the Android values are less reliable than the iOS ones.

Raw files in `raw/`: `ios-before-{1,2,3}.mp4`, `ios-after-{1,2,3}.mp4`, `android-before-1.mp4`,
`android-after-1.mp4`, `ios-before-devtools-full.png`, `ios-after-devtools-full.png`.

Not captured: Instruments / Android Studio before/after (optional; skipped, and the screen was
locked), D4 step column, Android DevTools Performance panel.
