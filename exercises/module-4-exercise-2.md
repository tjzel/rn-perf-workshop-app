# Module 4 — Exercise 2: Fix Compiler Bailouts, Effect Loops, and Context Re-Renders (D4 + D3)

Fix D4 first (compiler bailout, derived-state `useEffect`, duplicate analytics), then fix D3 (move
the 1-second timer, split Context, add `useDeferredValue` and `useTransition`, and keep tabs alive
with `<Activity>`) in `src/scenarios/search/search-dashboard-screen.tsx`.

## Compatible Targets

| Target                  | Status        | Notes                                                                        |
| ----------------------- | ------------- | ---------------------------------------------------------------------------- |
| iOS simulator           | Supported     | Full Argent E2E, React + Native profiling, and debugger logs                 |
| Physical iPhone         | Not supported | Argent React/Native profilers and debugger require an iOS simulator          |
| Android emulator        | Supported     | `argent e2e run` can time out on slow emulators; use iOS or physical Android |
| Physical Android device | Supported     | Faster E2E + real CPU timings; needs `adb reverse tcp:4600 tcp:4600`         |

## Setup

1. Stay on branch `module-4` (your Exercise 1 baseline stays saved on disk for `profiler-load`).
2. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you.

3. Open `src/scenarios/search/search-dashboard-screen.tsx` and
   `src/scenarios/search/search-analytics.ts`.
4. Run ESLint before editing to see the D4 lint errors on the baseline file:

    ```bash
    npx eslint src/scenarios/search/search-dashboard-screen.tsx
    ```

## Steps

### 1. Fix D4 — Compiler Bailout, Derived-State `useEffect`, and Duplicate Analytics

Edit `SummaryStrip` (and its usage in `SearchScreen`) in
`src/scenarios/search/search-dashboard-screen.tsx`:

1. Remove the render-time mutation (`stats.topRated = ...`) and pass `{ results, density }` cleanly
   so React Compiler compiles `SummaryStrip`.
2. Delete the derived-state `useEffect` + `useState` mirror and compute `topRated`, `averagePrice`,
   and `averageRating` directly during render.
3. Wrap `trackSearchSummary({ count: shownCount, density })` in `useEffectEvent` so toggling density
   no longer logs duplicate `[analytics] search_summary` events.
4. Run TypeScript and ESLint checks:

    ```bash
    npx tsc --noEmit
    npx eslint src/scenarios/search/search-dashboard-screen.tsx
    ```

5. _(Optional mid-check)_ Re-run the Exercise 1 profiling commands and verify `SummaryStrip` now
   shows `[React Compiler]` (and `Memo ✨` in DevTools), trailing `state: useState` commits dropped
   to `0`, and duplicate `[analytics]` logs when toggling density dropped to `0`.
    - **Mid-exercise checkpoint:** `git switch step/module-4-d4-compiler-bailout-effect`

### 2. Fix D3 — Localize the Timer, Split Context, Add Transitions, and Keep Tabs with `<Activity>`

Continue in `src/scenarios/search/search-dashboard-screen.tsx`:

1. Move `liveCount` and its 1-second `setInterval` out of `SearchScreen` into a `LiveUpdates`
   component inside `SearchBar`.
2. Split `DashboardContext` into `SearchResultsContext` and `DisplaySettingsContext`, and pass
   `selected`, `density`, and `onSelect` as props to `ResultRow`.
3. Defer `query` with `useDeferredValue`, wrap filter updates in `useTransition`, and render the
   `"Updating…"` pending label (`testID="search-pending"`).
4. Replace conditional tab rendering with `<Activity mode={...}>` so **results** and **facets** stay
   mounted when switching tabs.

For the exact before/after code and standalone `.diff` patches for both steps, see
[module-4-exercise-2-diff.md](./module-4-exercise-2-diff.md). To apply both patches in order:

```bash
git apply exercises/diffs/module-4-exercise-2/01-fix-d4-summary-strip.diff exercises/diffs/module-4-exercise-2/02-fix-d3-context-transitions-activity.diff
```

### 3. Verify, Re-Profile, and Compare with Baseline

1. Run TypeScript and ESLint checks:

    ```bash
    npx tsc --noEmit
    npx eslint src/scenarios/search/search-dashboard-screen.tsx
    ```

2. Run the exact same flow under both profilers and console log capture (stop React **first**, then
   Native):

    ```bash
    argent e2e run m4-search-open --device "$ARGENT_UDID"
    argent run debugger-connect
    argent run react-profiler-start
    argent run native-profiler-start
    argent e2e run m4-search-interactions --device "$ARGENT_UDID"
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > m4-after-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > m4-after-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > m4-after-combined.md
    argent run profiler-commit-query --mode render_counts
    argent run debugger-log-registry --levels info --tail 30
    ```

    Open `m4-after-react.md` and `m4-after-combined.md` (or `"reportFile"` if you ran without `jq`)
    in your editor to inspect your post-fix numbers **before** reloading the baseline session.

3. Check your post-fix numbers (loading the baseline replaces the active query target):
    - `react_render_ms`, total fiber renders, and `ResultRow` render count.
    - Trailing `SummaryStrip` `state: useState` commits (`0`).
    - `facets` → `results` tab-return remount commit (gone thanks to `<Activity>`).
    - Zero duplicate `[analytics] search_summary` events when toggling density.
4. Reload your Exercise 1 baseline and run the display commands (`profiler-load` restores the
   session into memory without printing a report):

    ```bash
    argent run profiler-load --mode list
    argent run profiler-load --mode load_react --session_id <baseline-react-session-id>
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > m4-baseline-reloaded-react.md) | jq 'del(.report)'
    argent run profiler-commit-query --mode render_counts
    ```

5. Two things to expect after the fix:
    - The deferred keystroke render still runs one synchronous `filterAndSort` call in
      `SearchScreen`. Transitions yield between React Fiber units, not in the middle of a single
      synchronous JS sort.
    - Argent's report may still print generic suggestions to add `React.memo` or `useMemo`. Do
      **not** follow those suggestions on components already marked `[React Compiler]`.

## What to Verify

- [ ] TypeScript (`tsc --noEmit`) and ESLint on `search-dashboard-screen.tsx` pass with zero errors
      and zero warnings.
- [ ] `SummaryStrip` now shows `[React Compiler]` in the React report and `Memo ✨` in DevTools.
- [ ] Comparing against your Exercise 1 baseline:
    - `react_render_ms` and `ResultRow` render counts drop sharply
    - Trailing `SummaryStrip` `state: useState` commits drop to `0`
    - Switching `facets` → `results` no longer triggers a remount commit
- [ ] Toggling density logs zero duplicate `[analytics] search_summary` events.

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-4/exercise-2/MANIFEST.md`](media/module-4/exercise-2/MANIFEST.md).

|                            | Before (`module-4`)                                                                                                                                                              | After (`solution/module-4`)                                                                                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS (DevTools Performance) | <img src="media/module-4/exercise-2/module-4-exercise-2-ios-before-devtools-performance.png" alt="DevTools Performance panel before the fix, Blocking lane renders" width="380"> | <img src="media/module-4/exercise-2/module-4-exercise-2-ios-after-devtools-performance.png" alt="DevTools Performance panel after the fix, Transition lane renders" width="380"> |

Videos (left before, right after, aligned on the first text change):
[iOS](media/module-4/exercise-2/module-4-exercise-2-ios-before-after.mp4),
[Android](media/module-4/exercise-2/module-4-exercise-2-android-before-after.mp4). No Android
DevTools Performance capture was made.

- The red JS-thread spinner stops in both before and after. The fix shows in the blue UI-thread
  spinner, the `Updating…` label under the count, and the move from the Blocking lane to the
  Transition lane.
- DevTools: before, the Blocking lane has a `Render` of 341.05 ms and the Transition lane is empty;
  after, the Blocking lane has only short `Event: change` slices (4.82 ms on one), and the
  Transition lane has 8 `Interrupted Render` blocks (first 152.62 ms) and 2 completed `Render`
  blocks.
- iOS blue UI spinner longest still, 3 runs: before median 600 ms, mean 566.7 ms, standard deviation
  57.7 ms; after median 133 ms, mean 133.3 ms, standard deviation 33.5 ms. The full spinner table,
  including the red spinner, is in the manifest.
- Android, 1 run each: blue UI spinner 933 ms before, 367 ms after; red JS spinner 2133 ms before,
  2067 ms after.

## Checkpoint Branches

- D4 fixed only: `git switch step/module-4-d4-compiler-bailout-effect`
- Full Module 4 solution (D4 + D3 fixed): `git switch solution/module-4`
