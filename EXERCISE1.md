# Module 4 — Exercise 1: Profile a React-Compiler-Enabled Screen

Profile `Live Search & Filter` (`/search`) before changing any code. See what React Compiler already
optimizes, what the shared Context re-renders still cause, and where the compiler bails out and runs
an extra `useEffect`.

## Setup

1. Switch to the Chapter 4 branch:

    ```bash
    git switch module-4
    ```

2. Make sure the local backend is running (`PORT=4600 npm run server`) and build/run the **Debug**
   dev build:

    ```bash
    # iOS simulator
    npx expo run:ios

    # Android emulator (for a USB device, run: adb reverse tcp:4600 tcp:4600 and prefix with EXPO_PUBLIC_API_URL=http://localhost:4600)
    npx expo run:android
    ```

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

Module 4 already includes two E2E files in `.argent/e2e/`:

- **Setup (`.argent/e2e/m4-search-open.yaml`):** Launches the app, taps **Slow search & filter**
  (`Live Search & Filter`), and waits until the search box is visible.
- **Interactions (`.argent/e2e/m4-search-interactions.yaml`):** Types `"kit"` into the search box,
  presses Enter, toggles the **Kitchen** filter chip, switches from the **categories** tab back to
  the **results** tab, and taps the density toggle button (**comfortable** / **compact**) twice.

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

3. Investigate `m4-baseline-react.md`, `m4-baseline-native.md`, and `m4-baseline-combined.md`.

### 3. Check Compiler Bailout and Re-Render Signals

1. **Check `[React Compiler]` tags (and DevTools `Memo ✨`):**
    - Ignore the top summary header `React Compiler: ✗` if Argent prints it. Look at the
      per-component `[React Compiler]` tags in the report and `Memo ✨` badges in React Native
      DevTools' **Components** panel.
    - `SearchScreen`, `SearchBar`, `CategoryBar`, `DensityToggle`, `ResultsList`, and `ResultRow`
      are already compiled (`[React Compiler]`).
    - **`SummaryStrip` is the only dashboard component missing `[React Compiler]` and `Memo ✨`**
      (compiler bailout).
2. **Run drill-down queries** (use a hot commit index from the report above; compiled component
   names in queries use the `Forget(...)` form printed by the report, such as
   `Forget(SearchScreen(./search.tsx))`):

    ```bash
    argent run profiler-commit-query --mode render_counts > renders.md
    argent run profiler-commit-query --mode cascade_tree --commit_index <commit-index>
    argent run profiler-commit-query --mode by_index --commit_index <commit-index>
    argent run profiler-cpu-query --mode component_cpu --component_name "Forget(SearchScreen(./search.tsx))"
    ```

    Check these four behaviors:
    - **1-second `liveCount` ticks:** Standalone tick commits stay under 16 ms (because React
      Compiler skips `filterAndSort`), so they do not appear as red hot commits on their own. Look
      for them in:
        - `renders.md` (and the **Top Components by Total Render Cost** table in
          `m4-baseline-react.md`, second number in `Renders`): `SearchScreen` re-renders ~1 time/s
          and `ResultRow` re-renders ~250–300 times/s (`context changed`) across all commits, far
          more than the user interactions in the flow.
        - **Slow React Batches** in `m4-baseline-react.md`: when a tick lands next to a hot commit,
          it appears as a `🔵 (margin)` commit where `SearchScreen` has < 1 ms `self` time yet
          `ResultRow ×300` still re-renders with `context changed`.
        - React Native DevTools (**⚛️ Profiler** tab): enable **⚙️ Settings → Profiler → Record why
          each component rendered while profiling**, record for 3–4 seconds without touching the
          app, and stop — you will see one commit per second where `SearchScreen` changed hooks and
          every `ResultRow` re-rendered because of `Context`.
    - **Keystroke and filter commits:** Look in **Slow React Batches** in `m4-baseline-react.md` for
      the early `🔴` commits (`SearchScreen` with high `self` time — often 100–250 ms — plus
      `ResultsList`, `ResultRow ×300`, `SearchBar`, `CategoryBar`, and `DensityToggle` re-rendering
      with `context changed` / `parent re-render`). Check **CPU during this commit** right below
      (and `profiler-cpu-query --mode component_cpu`) for `stringPrototypeNormalize` /
      `regExpPrototypeSymbolSplit` from `filterAndSort`, and check the JS thread (`mqt_v_js` on
      Android, `com.facebook.react.runtime.JavaScript` on iOS) in `m4-baseline-native.md` or the
      native trace at the same timestamps.
    - **Trailing `SummaryStrip` commit:** Look in **Slow React Batches** in `m4-baseline-react.md`
      for the small `🔵 (margin)` commit (~1 ms) immediately after each keystroke, filter, or
      density `🔴` commit — it lists `SummaryStrip` with reason `state: useState` from its
      derived-state `useEffect`.
    - **Tab return (`categories` → `results`):** Look in **Slow React Batches** in
      `m4-baseline-react.md` for the large `🔴` commit right after the short `🟡` `CategoriesPanel`
      (`(mount)`) commit: `ResultsList` and `ResultRow ×300` both show `(mount)` because
      `ResultsList` unmounted when leaving the tab and mounts all 300 rows again from scratch. You
      can also confirm the `Mounts` column in `renders.md` and inspect the full tree with
      `profiler-commit-query --mode by_index --commit_index <tab-return-commit>`.

3. **Check console logs for duplicate analytics events:**

    ```bash
    argent run debugger-log-registry --levels info --tail 30
    ```

    Confirm `[analytics] search_summary count=... density=...` fired once per density tap (two
    events for the two taps), even though density does not change the search results.

## What to Verify

- [ ] In the React report and DevTools (**Components**), `SearchScreen`, `SearchBar`, `CategoryBar`,
      `DensityToggle`, `ResultsList`, and `ResultRow` show `[React Compiler]` / `Memo ✨`, while
      `SummaryStrip` is missing both.
- [ ] Commit queries confirm the baseline problems:
    - `ResultRow` re-renders across the list with `context changed`
    - Trailing `SummaryStrip` commits (`state: useState`) follow keystrokes
    - Switching `categories` → `results` causes a large remount commit
- [ ] Console logs show one extra `[analytics] search_summary` event per density tap (two for the
      two taps).
- [ ] Your baseline React and Native sessions appear in `profiler-load --mode list` for Exercise 2.
