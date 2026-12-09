# Module 4 — Exercise 1: Profile a React-Compiler-Enabled Screen (D3 + D4)

Profile `Live Search & Filter` (`/search`) before changing any code. See what React Compiler already
optimizes, what the monolithic Context re-render problem (D3) still causes, and where the compiler
bails out and runs an extra `useEffect` (D4).

## Compatible Targets

| Target                  | Status        | Notes                                                                        |
| ----------------------- | ------------- | ---------------------------------------------------------------------------- |
| iOS simulator           | Supported     | Full Argent E2E, React + Native profiling, and debugger logs                 |
| Physical iPhone         | Not supported | Argent React/Native profilers and debugger require an iOS simulator          |
| Android emulator        | Supported     | `argent e2e run` can time out on slow emulators; use iOS or physical Android |
| Physical Android device | Supported     | Faster E2E + real CPU timings; needs `adb reverse tcp:4600 tcp:4600`         |

## Setup

1. Switch to the Chapter 4 branch (no native rebuild needed—Metro reload only):

    ```bash
    git switch module-4
    ```

2. Make sure the local backend (`PORT=4600 npm run server`), Metro, and the Expo Development build
   are running. If you start from a fresh clone, follow the Setup of Module 2 Exercise 1 first
   (install, build, backend).
3. Check `app.config.ts` to confirm React Compiler is already turned on
   (`experiments.reactCompiler: true`).
4. List your devices in Argent and export your device ID (`udid` on iOS simulator, `serial` on
   Android) so every `argent run` command below picks your device automatically:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you.

5. Open React Native DevTools by pressing `j` in the Metro terminal (you will use its **Components**
   panel to check `Memo ✨` badges).

## Steps

### 1. Run the Pre-Recorded Two-Part E2E Flow

Module 4 already includes two E2E files in `.argent/e2e/` so `launch:` stays separate from the
profiled interactions:

- **Setup (`.argent/e2e/m4-search-open.yaml`):** Launches the app, taps
  **`D3  Shared Context re-rendering all rows`** (`Live Search & Filter`), and waits until the
  search box is visible.
- **Interactions (`.argent/e2e/m4-search-interactions.yaml`):** Types `"kit"` into the search box,
  presses Enter (so the iOS keyboard does not cover the tab buttons), toggles the **Kitchen** filter
  chip, switches from the **facets** tab back to the **results** tab, and taps the density toggle
  button (**comfortable** / **compact**) twice.

Run both files once to verify they pass:

```bash
argent e2e run m4-search-open --device "$ARGENT_UDID"
argent e2e run m4-search-interactions --device "$ARGENT_UDID"
```

### 2. Capture a Baseline React + Native Profile and Console Logs

1. Open `/search`, connect the debugger for console logs, start both profilers, replay only the
   interaction file, and stop the React profiler **first**, then the native profiler:

    ```bash
    argent e2e run m4-search-open --device "$ARGENT_UDID"
    argent run debugger-connect
    argent run react-profiler-start
    argent run native-profiler-start
    argent e2e run m4-search-interactions --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    ```

2. Generate and save the reports (the baseline sessions also stay saved on disk for `profiler-load`
   in Exercise 2):

    ```bash
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > m4-baseline-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > m4-baseline-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > m4-baseline-combined.md
    ```

    Open `m4-baseline-react.md`, `m4-baseline-native.md`, and `m4-baseline-combined.md` (or the
    `"reportFile"` paths printed without `jq`) in your editor. You can also drop
    `"sessionFiles.cpuProfile"` (`_cpu.json`) into [speedscope.app](https://www.speedscope.app) or
    open `"traceFile"` in Xcode Instruments (`open <traceFile>`) /
    [ui.perfetto.dev](https://ui.perfetto.dev). See `README.md` for all viewers.

### 3. Check Both D3 and D4 Signals

1. **Check `[React Compiler]` tags (and DevTools `Memo ✨`):**
    - Ignore the top summary header `React Compiler: ✗` if Argent prints it. Look at the
      per-component `[React Compiler]` tags in the report and `Memo ✨` badges in React Native
      DevTools' **Components** panel.
    - `SearchScreen`, `SearchBar`, `FacetBar`, `DensityToggle`, `ResultsList`, and `ResultRow` are
      already compiled (`[React Compiler]`).
    - **`SummaryStrip` is the only dashboard component missing `[React Compiler]` and `Memo ✨`**
      (D4 compiler bailout).
2. **Run drill-down queries** (use a hot commit index from the report above; compiled component
   names in queries use the `Forget(...)` form printed by the report, such as
   `Forget(SearchScreen(./search.tsx))`):

    ```bash
    argent run profiler-commit-query --mode render_counts
    argent run profiler-commit-query --mode cascade_tree --commit_index <commit-index>
    argent run profiler-commit-query --mode by_index --commit_index <commit-index>
    argent run profiler-cpu-query --mode component_cpu --component_name "Forget(SearchScreen(./search.tsx))"
    ```

    Check these four behaviors:
    - **1-second `liveCount` ticks:** Standalone tick commits are under 16 ms so they do not appear
      in the hot-commits list, but `render_counts` (and commits next to the tab-return commit) show
      that `DashboardContext` still re-renders ~300 `ResultRow`s (`context changed`) even though
      React Compiler skipped `filterAndSort`.
    - **Keystroke commits:** `SearchScreen` runs `filterAndSort` synchronously on the JS thread
      (`mqt_v_js` on Android, `com.facebook.react.runtime.JavaScript` on iOS) and re-renders all
      Context consumers.
    - **Trailing `SummaryStrip` commit:** Right after each keystroke commit, `SummaryStrip` fires a
      second commit (`state: useState`) caused by its derived-state `useEffect` (D4).
    - **Tab return (`facets` → `results`):** Large remount commit because `ResultsList` unmounted
      and mounts all 300 rows again from scratch.

3. **Check console logs for duplicate analytics events:**

    ```bash
    argent run debugger-log-registry --levels info --tail 30
    ```

    Confirm `[analytics] search_summary count=... density=...` fired once per density tap (two
    events for the two taps), even though density does not change the search results.

## What to Verify

- [ ] In the React report and DevTools (**Components**), `SearchScreen`, `SearchBar`, `FacetBar`,
      `DensityToggle`, `ResultsList`, and `ResultRow` show `[React Compiler]` / `Memo ✨`, while
      `SummaryStrip` is missing both.
- [ ] Commit queries confirm the baseline problems:
    - `ResultRow` re-renders across the list with `context changed`
    - Trailing `SummaryStrip` commits (`state: useState`) follow keystrokes
    - Switching `facets` → `results` causes a large remount commit
- [ ] Console logs show one extra `[analytics] search_summary` event per density tap (two for the
      two taps).
- [ ] Your baseline React and Native sessions appear in `profiler-load --mode list` for Exercise 2.

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-4/exercise-2/MANIFEST.md`](media/module-4/exercise-2/MANIFEST.md).

<img src="media/module-4/exercise-2/module-4-exercise-2-ios-before-devtools-performance.png" alt="React Native DevTools Performance panel before the fix, iOS" width="380">

Video: [iOS](media/module-4/exercise-2/module-4-exercise-2-ios-before-after.mp4),
[Android](media/module-4/exercise-2/module-4-exercise-2-android-before-after.mp4). For this exercise
use the left side (before); the right side is the Exercise 2 fix.

- DevTools Performance panel (iOS, `module-4`): the `Scheduler ⚛` Blocking lane has one long
  `Render` per batch of keystrokes (first 341.05 ms, from `onChangeText`) and a second `Render` of
  195.35 ms (`SummaryStrip`); the Transition lane is empty.
- iOS typing, 3 runs: blue UI spinner longest still median 600 ms, mean 566.7 ms, standard deviation
  57.7 ms; red JS spinner longest still median 1533 ms, mean 1500 ms, standard deviation 88.3 ms.
- Android typing, 1 run: blue UI spinner longest still median 933 ms, red JS spinner 2133 ms.
