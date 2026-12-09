# Module 5 — Exercise 1: Fix List Images, View Flattening, and Benchmark Lists on `/catalog`

Fix image decoding and broken Fabric View Flattening one by one. Then benchmark at least two list
setups on the exact same Argent fast-scroll E2E test — measuring **scroll performance** (dropped
frames, Main-thread hitches, JS render time, and blank cells) as well as **memory**.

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

4. In the app, tap **Catalog scrolling & images** (`Catalog Feed`) to see the screen, and open
   [`src/scenarios/catalog/catalog-feed-screen.tsx`](./src/scenarios/catalog/catalog-feed-screen.tsx).

## Steps

### 1. Record a Repeatable Fast-Scroll E2E Flow and Capture Baseline

1. Prompt your coding agent (with Argent MCP connected) to record two E2E files live so `launch:`
   stays separate from the profiled scroll steps (do **not** tap the app manually while recording):

    ```text
    Using Argent MCP live recording (e2e-start-recording -> e2e-add-step -> e2e-finish-recording), record two E2E files for com.swmansion.workshopops:

    1. Standalone setup .argent/e2e/m5-catalog-open.yaml: restart-app (launch:), wait for testID="m5-d2", tap m5-d2, and wait for testID="catalog-row-174".
    2. Interaction fragment .argent/e2e/m5-catalog-scroll.yaml (no launch:; set the open flow as executionPrerequisite): wait for testID="catalog-row-174", run 6-8 fast upward swipes over the list, and wait for idle: true.

    Do not write YAML from memory.
    ```

2. Replay both files from your terminal:

    ```bash
    argent e2e run m5-catalog-open --device "$ARGENT_UDID"
    argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"
    ```

3. Record a **separate screen video** to judge baseline scroll smoothness, stutter, and blank cells
   visually:

    ```bash
    argent e2e run m5-catalog-open --device "$ARGENT_UDID"
    argent run screen-recording-start --timeLimitSeconds 75
    argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"
    argent run screen-recording-stop
    ```

    Open the MP4 path printed by `screen-recording-stop` and watch how smoothly the list scrolls and
    whether blank areas flash during fast flings.

4. Run a **separate React + Native profile** to measure baseline scroll performance:

    ```bash
    argent e2e run m5-catalog-open --device "$ARGENT_UDID"
    argent run react-profiler-start
    argent run native-profiler-start
    argent e2e run m5-catalog-scroll --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > catalog-baseline-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > catalog-baseline-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > catalog-baseline-combined.md
    argent run profiler-commit-query --mode render_counts > catalog-baseline-renders.md
    ```

    Open `catalog-baseline-react.md`, `catalog-baseline-native.md`, `catalog-baseline-combined.md`,
    and `catalog-baseline-renders.md` to record your baseline scroll metrics:
    - **Native scroll smoothness:** Main-thread hangs and janky/dropped frames in
      `catalog-baseline-native.md` (and open `"traceFile"` in Xcode Instruments /
      [ui.perfetto.dev](https://ui.perfetto.dev) to inspect frame hitches and Main-thread stalls).
    - **JS scroll render cost:** `react_render_ms`, peak 1 s %, hot commits in
      `catalog-baseline-react.md`, and `CatalogRow` mount/re-render counts in
      `catalog-baseline-renders.md`.
    - **Correlation:** `catalog-baseline-combined.md` to see which scroll hitches line up with React
      commits versus native view creation or image decoding.

    The sessions also stay saved on disk for `profiler-load`.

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

6. Count the native views inside one row (make sure you are at the top of `/catalog`, e.g. run
   `argent e2e run m5-catalog-open --device "$ARGENT_UDID"` first):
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

    - **Android:** Open Android Studio's **Layout Inspector** on the running app and count the
      `ReactViewGroup` wrappers inside one row.

### 2. Fix Image Downsampling

Edit `CatalogRow`'s `<Image>` in
[`src/scenarios/catalog/catalog-feed-screen.tsx`](./src/scenarios/catalog/catalog-feed-screen.tsx):

1. First, **remove `allowDownscaling={false}` only**, replay `m5-catalog-scroll`, and measure memory
   again before adding anything else:
    - **Android:** `TOTAL PSS` drops right away once Glide downscales each full-resolution photo to
      `96×96`.
    - **iOS:** `phys_footprint` **rises** first.
2. Add `enforceEarlyResizing` (iOS) to `<Image>` so iOS also decodes directly at the target view
   size.

To apply the complete image downsampling patch and inspect it in your IDE (or with `git diff`):

```bash
git apply diffs/exercise-1/01-image-downsampling.diff
```

Verify this step:

- Replay `m5-catalog-scroll` and re-check memory (`TOTAL PSS` / `phys_footprint`) and Main-thread
  image-decode hitches in the native trace.

### 3. Fix Fabric View Flattening

Keep the exact same `<View>` component tree in
[`src/scenarios/catalog/catalog-feed-screen.tsx`](./src/scenarios/catalog/catalog-feed-screen.tsx)
and remove only the props that force Fabric to allocate a native view (`formsView == true` in
`ViewShadowNode::initialize()`):

- Remove the 4 layout-wrapper `testID`s (`catalog-row-outer-*`, `catalog-row-inner-*`,
  `catalog-row-media-*`, `catalog-row-body-*`), keeping `testID="catalog-row-${item.id}"` on
  `<Pressable>`. Note that React Native does **not** strip `testID` in Release builds.
- Remove the redundant `backgroundColor: "#FFFFFF"` (and `opacity: 1`) from `rowOuter`, `rowInner`,
  `body`, `titleWrapper`, `metaWrapper`, `badges`, and `priceWrapper`.

To apply this step's patch and inspect it in your IDE (or with `git diff`):

```bash
git apply diffs/exercise-1/02-view-flattening.diff
```

Verify this step:

- Re-run Step 1.6 (`native-find-views` on iOS or Layout Inspector on Android) and confirm that even
  with the exact same `<View>` tree in JSX, Fabric now flattens the 6 layout-only wrappers
  (`rowInner`, `body`, `titleWrapper`, `metaWrapper`, `badges`, `priceWrapper`), dropping the native
  view count inside `catalog-row-174`.
- Run `npx tsc --noEmit` and `npx eslint src/scenarios/catalog/catalog-feed-screen.tsx`.
- _(Optional mid-check)_ Replay the Step 1.4 scroll profile to see how much scroll render time and
  Main-thread jank already dropped before changing the list component at all.

### 4. Benchmark At Least Two List Setups on the Same Scroll YAML

Now test at least two list setups on the exact same `m5-catalog-scroll.yaml` (keeping the image and
View Flattening fixes from Steps 2–3 in place). Both `@shopify/flash-list` and `@legendapp/list` are
already installed and are pure JavaScript/TypeScript on Fabric, so switching candidates requires no
native rebuild (just revert the previous `03*.diff` with `git apply -R` before applying the next
one):

- **Option A — Tuned `FlatList`:** Remove `removeClippedSubviews={false}`, add a fixed `ROW_HEIGHT`
  and `getItemLayout`, add `keyExtractor`, and tune `windowSize`, `maxToRenderPerBatch`, and
  `initialNumToRender`.

    ```bash
    git apply diffs/exercise-1/03a-tuned-flatlist.diff
    # When switching to another option:
    git apply -R diffs/exercise-1/03a-tuned-flatlist.diff
    ```

- **Option B — `FlashList` v2 (`@shopify/flash-list` 2.3.x).**

    ```bash
    git apply diffs/exercise-1/03b-flashlist-v2.diff
    # When switching to another option:
    git apply -R diffs/exercise-1/03b-flashlist-v2.diff
    ```

- **Option C — `LegendList` (`@legendapp/list` 3.9.x).** Import it from
  `@legendapp/list/react-native` (the package has no root export; toggle `recycleItems` on/off to
  compare recycling modes).

    ```bash
    git apply diffs/exercise-1/03c-legendlist.diff
    # When switching to another option:
    git apply -R diffs/exercise-1/03c-legendlist.diff
    ```

### 5. Compare Scroll Performance and Memory Across Candidates

1. For each list setup you benchmark, run 2–3 profile passes (Step 1.4, saving reports under a clear
   prefix such as `catalog-flatlist-*`, `catalog-flashlist-*`, or `catalog-legendlist-*`; changes
   under 10–15% are normal run-to-run noise), measure post-scroll memory (Step 1.5), and capture one
   separate screen recording pass (Step 1.3) to inspect visual smoothness and blank cells.
2. Note how far down the list the same swipe YAML scrolled in each setup — faster list libraries can
   cover more rows per fling, so compare scroll distance alongside frame hitches and memory.
3. Reload earlier sessions and run the analyze commands (`argent run profiler-load` restores a
   session into memory without printing a report):

    ```bash
    argent run profiler-load --mode list
    argent run profiler-load --mode load_react --session_id <react-session-id>
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > catalog-reloaded-react.md) | jq 'del(.report)'
    argent run profiler-commit-query --mode render_counts
    argent run profiler-load --mode load_native --session_id <native-session-id>
    argent run native-profiler-analyze | tee >(jq -r .report > catalog-reloaded-native.md) | jq 'del(.report)'
    ```

    Compare baseline, the image/flattening fixes (Steps 2–3), and your list candidates on:
    - **Scroll smoothness & hitches:** Main-thread hangs, dropped/janky frames in
      `native-profiler-analyze` (and Hitches in Instruments / `Actual Timeline` in Perfetto).
    - **JS scroll render cost:** `react_render_ms`, peak 1 s %, hot commits, and `CatalogRow`
      mount/re-render counts (`render_counts`).
    - **Visual quality & blank cells:** blank gaps, stutter, and scroll distance in the separate
      screen recording (`open <path>.mp4` on macOS).
    - **Resource footprint:** post-scroll memory (`TOTAL PSS` on Android / `phys_footprint` on iOS)
      and native views per row (`native-find-views` / Layout Inspector).

## What to Verify

- [ ] **Image memory (measured right after `m5-catalog-scroll`):**
    - **Android:** `TOTAL PSS` drops once `allowDownscaling={false}` is removed.
    - **iOS simulator:** `phys_footprint` rises when only `allowDownscaling={false}` is removed,
      then drops after adding `enforceEarlyResizing`.
- [ ] **View Flattening:** The native view count inside `catalog-row-174` drops after applying
      `02-view-flattening.diff` (`native-find-views` on iOS, Android Studio Layout Inspector on
      Android).
- [ ] **List scroll benchmark:** You compared at least two list setups using the exact same
      `m5-catalog-scroll` replay across **scroll smoothness** (Main-thread hitches, dropped frames,
      JS render time, blank cells, and scroll distance) **and** memory.
