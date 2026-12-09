# Module 5 — Exercise 1: Fix List Images, View Flattening, and Benchmark Lists on `/catalog` (D2)

Fix image decoding and broken Fabric View Flattening in
`src/scenarios/catalog/catalog-feed-screen.tsx` first, then benchmark at least two list setups on
the exact same Argent fast-scroll E2E test.

## Compatible Targets

| Target                  | Status        | Notes                                                                                        |
| ----------------------- | ------------- | -------------------------------------------------------------------------------------------- |
| iOS simulator           | Supported     | Uses `footprint <pid>` for memory and `native-find-views` for view counts; includes iOS step |
| Physical iPhone         | Not supported | Argent React/Native profilers and `native-find-views` require an iOS simulator               |
| Android emulator        | Supported     | Uses `dumpsys meminfo` for memory and Android Studio Layout Inspector for view counts        |
| Physical Android device | Supported     | Best for final list benchmarks (validate on Release); needs `adb reverse tcp:4600 tcp:4600`  |

## Setup

1. Switch to the Chapter 5 branch (no native rebuild needed—Metro reload only; if you start from a
   fresh clone, follow the Setup of Module 2 Exercise 1 first):

    ```bash
    git switch module-5
    ```

2. Make sure the local backend (`PORT=4600 npm run server`), Metro, and the Expo Development build
   are running.
3. List your devices in Argent and export your device ID (`udid` on iOS simulator, `serial` on
   Android) so every `argent run` command below picks your device automatically:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you. Only recording a new E2E test (Step 1) must be done by
    your coding agent.

4. In the app, tap **`D2  Heavy list rows & unresized images`** (`Catalog Feed`) to see the screen,
   and open `src/scenarios/catalog/catalog-feed-screen.tsx`.

## Steps

### 1. Record a Repeatable Fast-Scroll E2E Flow and Capture Baseline

1. Prompt your coding agent (with Argent MCP connected) to record two E2E files live so `launch:`
   stays separate from the profiled scroll steps (do **not** tap the app manually while recording):

    > "Using Argent MCP live recording (`e2e-start-recording` → `e2e-add-step` →
    > `e2e-finish-recording`), record two E2E files for `com.swmansion.workshopops`:
    >
    > 1. Standalone setup `.argent/e2e/m5-catalog-open.yaml`: `restart-app` (`launch:`), wait for
    >    `testID="m5-d2"`, tap `m5-d2`, and wait for `testID="catalog-row-174"`.
    > 2. Interaction fragment `.argent/e2e/m5-catalog-scroll.yaml` (no `launch:`; set the open flow
    >    as `executionPrerequisite`): wait for `testID="catalog-row-174"`, run 6–8 fast upward
    >    swipes over the list, and wait for `idle: true`.
    >
    > Do not write YAML from memory."

2. Replay both files from your terminal:

    ```bash
    argent e2e run m5-catalog-open --device "$ARGENT_UDID"
    argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"
    ```

3. Record a **separate screen video** (do not record video during profiling) to see baseline blank
   cells and stutter:

    ```bash
    argent e2e run m5-catalog-open --device "$ARGENT_UDID"
    argent run screen-recording-start --timeLimitSeconds 75
    argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"
    argent run screen-recording-stop
    ```

    Open the MP4 path printed by `screen-recording-stop` and watch the scroll.

4. Run a **separate React + Native profile** (video off, stop React **first**, then Native):

    ```bash
    argent e2e run m5-catalog-open --device "$ARGENT_UDID"
    argent run react-profiler-start
    argent run native-profiler-start
    argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d2-baseline-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > d2-baseline-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > d2-baseline-combined.md
    ```

    Open `d2-baseline-react.md`, `d2-baseline-native.md`, and `d2-baseline-combined.md` (or the
    `"reportFile"` paths printed without `jq`) in your editor to check `react_render_ms`, hot
    commits, and Main-thread hangs. Open `"traceFile"` from `native-profiler-stop` in Xcode
    Instruments (`open <traceFile>`) or [ui.perfetto.dev](https://ui.perfetto.dev) to inspect the
    raw native trace (see `README.md` for all viewers). The sessions also stay saved on disk for
    `profiler-load`.

5. Measure app memory right after the last swipe. Argent's native report shows RSS growth on
   Android, but has no memory data on iOS, so measure memory directly at the same point after every
   scroll pass:
    - **Android:**

        ```bash
        adb shell dumpsys meminfo com.swmansion.workshopops | grep "TOTAL PSS"
        ```

    - **iOS simulator:**

        ```bash
        footprint "$(pgrep -f WorkshopOps.app | head -n 1)" | grep 'phys_footprint:'
        ```

6. Count the native views inside one row (before fixing View Flattening):
    - **iOS simulator:**

        ```bash
        argent run native-find-views \
          --bundleId com.swmansion.workshopops \
          --identifier catalog-row-174 \
          --includeChildren \
          --fields className \
          --fields identifier \
          --fields depth
        ```

        Count the `RCTViewComponentView` entries under the row and check the total number of native
        views. Notice the wrapper views sit as siblings at depth 1: Fabric keeps each wrapper as a
        native view while moving its children up to the row.

    - **Android:** Open Android Studio's **Layout Inspector** on the running app and count the
      `ReactViewGroup` wrappers inside one row.

### 2. Fix Image Downsampling and View Flattening Before Changing the List

Edit `CatalogRow` in `src/scenarios/catalog/catalog-feed-screen.tsx`:

1. **Remove `allowDownscaling={false}` on `CatalogRow`'s `<Image>`**, replay the scroll flow, and
   measure memory again before changing anything else:
    - **Android:** Memory drops once Glide downscales each 1200×900 PNG (~4.3 MB bitmap) to `96×96`.
    - **iOS:** Memory **rises** first. Check why in `node_modules/expo-image/ios/ImageView.swift`
      (`processImage`, `downscaledSize`, `thumbnailPixelSize`), then add `enforceEarlyResizing` (iOS
      only) to `<Image>` and measure memory again.
2. **Fix Fabric View Flattening and formatter caching:** Remove layout-wrapper `testID`s and
   redundant `backgroundColor` / `opacity: 1` styles inside `CatalogRow` (keeping
   `testID="catalog-row-${item.id}"` on `<Pressable>`), and cache `Intl.NumberFormat` per `locale`
   and `currency`. Views that only wrap or space their children can usually be folded into their
   parent: move their styles up to the parent and delete the wrapper, and delete any style entries
   that are no longer referenced.
3. Count the native views of `catalog-row-174` again (Step 1.6), replay the profiling pass (Step
   1.4, 2–3 passes) and memory check (Step 1.5), and compare against baseline with
   `argent run profiler-load`.

For the exact before/after code and standalone `.diff` patches (including Option A below), see
[module-5-exercise-1-diff.md](./module-5-exercise-1-diff.md). To apply both patches in order:

```bash
git apply exercises/diffs/module-5-exercise-1/01-d2-images-and-flattening.diff exercises/diffs/module-5-exercise-1/02-d2-tuned-flatlist.diff
```

### 3. Benchmark At Least Two List Setups on the Same Scroll YAML

Test at least two of these setups on the exact same `m5-catalog-scroll.yaml`:

- **Option A — Tuned `FlatList`:** Remove `removeClippedSubviews={false}`, tune `windowSize`,
  `maxToRenderPerBatch`, and `initialNumToRender`, and add `getItemLayout` for fixed-height rows.
- **Option B — `FlashList` v2 (`@shopify/flash-list` 2.3.x):** Fabric-only JS list using synchronous
  Fabric layout (no `estimatedItemSize` needed; check that row state resets cleanly when cells are
  recycled).
- **Option C — `LegendList` (`@legendapp/list` 3.9.x):** Pure TypeScript with no native code; test
  `recycleItems={false}` (default) vs. `recycleItems={true}`. Import it from
  `@legendapp/list/react-native` (the package has no root export).

_(Installing a pure-JS package like `@legendapp/list` needs only a Metro restart; installing a
native package requires rebuilding the dev build with `npx expo run:ios` or
`npx expo run:android`.)_

### 4. Compare Candidates

1. Run 2–3 profile passes per setup (changes under 10–15% are normal run-to-run noise) plus one
   separate screen recording pass (`argent run screen-recording-start --timeLimitSeconds 75` →
   `argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"` → `argent run screen-recording-stop`)
   to check for blank cells.
2. Note that the same swipe YAML can scroll a different distance depending on the list component, so
   keep distance and rendered row count in mind when comparing memory.
3. Reload earlier sessions and run the analyze commands (`profiler-load` restores a session into
   memory without printing a report):

    ```bash
    argent run profiler-load --mode list
    argent run profiler-load --mode load_react --session_id <react-session-id>
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d2-reloaded-react.md) | jq 'del(.report)'
    argent run profiler-load --mode load_native --session_id <native-session-id>
    argent run native-profiler-analyze | tee >(jq -r .report > d2-reloaded-native.md) | jq 'del(.report)'
    ```

    Compare baseline, downscaling/flattening fixes, and your list setups on:
    - `react_render_ms`, hot commits, and Main-thread hangs
    - Memory (`TOTAL PSS` on Android / `phys_footprint` on iOS)
    - Native views per row (`native-find-views` / Layout Inspector)
    - Blank cells in the separate screen recording (`open <path>.mp4` on macOS)

## What to Verify

- [ ] **Image memory (measured right after `m5-catalog-scroll`):**
    - **Android:** `TOTAL PSS` drops once `allowDownscaling={false}` is removed.
    - **iOS simulator:** `phys_footprint` rises when only `allowDownscaling={false}` is removed,
      then drops after adding `enforceEarlyResizing`.
- [ ] **View Flattening:** The native view count inside `catalog-row-174` drops after removing
      wrapper `testID`s and redundant background styles (`native-find-views` on iOS, Android Studio
      Layout Inspector on Android).
- [ ] **List benchmark:** You compared at least two list setups using the exact same
      `m5-catalog-scroll` replay across render time, memory, and blank cells in the screen
      recording. _(Validate final production choices on a physical mid-range Android Release
      build.)_

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-5/exercise-1/MANIFEST.md`](media/module-5/exercise-1/MANIFEST.md).

|                               | Before (`module-5`)                                                                                                                                                 | After (Step 2 fix)                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS (Instruments Allocations) | <img src="media/module-5/exercise-1/module-5-exercise-1-ios-before-instruments.png" alt="Instruments Allocations before the fix" width="380">                       | <img src="media/module-5/exercise-1/module-5-exercise-1-ios-after-instruments.png" alt="Instruments Allocations after the fix" width="380">                       |
| Android (Android Studio)      | <img src="media/module-5/exercise-1/module-5-exercise-1-android-before-android-studio.png" alt="Android Studio memory and janky frames before the fix" width="380"> | <img src="media/module-5/exercise-1/module-5-exercise-1-android-after-android-studio.png" alt="Android Studio memory and janky frames after the fix" width="380"> |

Videos (left before, right after, same 7-flick scroll):
[iOS](media/module-5/exercise-1/module-5-exercise-1-ios-before-after.mp4),
[Android](media/module-5/exercise-1/module-5-exercise-1-android-before-after.mp4).

Memory right after the last swipe of the scroll flow, 3 fresh launches each:

| Metric                    | Before median / mean / sd  | After median / mean / sd    |
| ------------------------- | -------------------------- | --------------------------- |
| iOS `phys_footprint` (MB) | 478 / 470.7 / 22.9         | 509 / 491.3 / 36.8          |
| Android `TOTAL PSS` (KB)  | 964512 / 967813.3 / 8711.5 | 603807 / 602367.3 / 10148.4 |

- iOS `phys_footprint` did not drop with the fix in these runs, while the Allocations
  `VM: CG Raster Data` dropped from 490.88 MiB to 28.75 MiB.
- Android jank during the scroll: before 35 janky frames (median 108 ms, mean 112.1 ms, standard
  deviation 51.8 ms); after 11 (median 34 ms, mean 33.2 ms, standard deviation 11.9 ms).
- iOS native views in `catalog-row-174`: 22 before, 15 after (`RCTViewComponentView` 10 → 3).
