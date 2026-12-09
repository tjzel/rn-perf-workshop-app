# Module 4 — Exercise 2: Fix Compiler Bailouts, Effect Loops, and Context Re-Renders

Fix the search dashboard issues in `src/scenarios/search/` one by one. All edits are
JavaScript-only, so Metro Fast Refresh applies each fix immediately with no native rebuild required.

## Setup

1. Stay on branch `module-4` (your Exercise 1 baseline stays saved on disk for `profiler-load`).
2. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you.

3. Open the files under `src/scenarios/search/`:
    - [`src/scenarios/search/summary-strip.tsx`](./src/scenarios/search/summary-strip.tsx)
    - [`src/scenarios/search/dashboard-context.tsx`](./src/scenarios/search/dashboard-context.tsx)
    - [`src/scenarios/search/search-controls.tsx`](./src/scenarios/search/search-controls.tsx)
    - [`src/scenarios/search/results-list.tsx`](./src/scenarios/search/results-list.tsx)
    - [`src/scenarios/search/search-dashboard-screen.tsx`](./src/scenarios/search/search-dashboard-screen.tsx)
    - [`src/scenarios/search/search-analytics.ts`](./src/scenarios/search/search-analytics.ts)
4. Run ESLint before editing to see the React Compiler and hook lint errors on the baseline files:

    ```bash
    npx eslint src/scenarios/search/
    ```

## Steps

### 1. Fix Compiler Bailout, Derived-State `useEffect`, and Duplicate Analytics

Edit [`src/scenarios/search/summary-strip.tsx`](./src/scenarios/search/summary-strip.tsx):

1. Remove the render-time ref mutation (`topRatedRef.current = ...`) so React Compiler compiles
   `SummaryStrip`.
2. Delete the derived-state `useEffect` + `useState` mirror (`summary`) and compute `topRated`,
   `count`, `averagePrice`, and `averageRating` directly during render.
3. Wrap `trackSearchSummary({ count: shownCount, density })` in `useEffectEvent` so toggling density
   no longer logs duplicate `[analytics] search_summary` events.

To apply this step's patch (edits only `summary-strip.tsx`) and inspect the changes in your IDE (or
with `git diff`):

```bash
git apply diffs/exercise-2/01-fix-summary-strip.diff
```

Verify this step:

1. Run TypeScript and ESLint checks (both should now pass with zero errors and zero warnings):

    ```bash
    npx tsc --noEmit
    npx eslint src/scenarios/search/
    ```

2. _(Optional quick check)_ Re-run the Exercise 1 profiling flow and confirm `SummaryStrip` now
   shows `[React Compiler]` (and `Memo ✨` in DevTools), trailing `state: useState` commits drop to
   `0`, and duplicate `[analytics] search_summary` logs when toggling density drop to `0`.

### 2. Localize the 1-Second Live Updates Timer

Move `liveCount` and its 1-second `setInterval` out of
[`src/scenarios/search/search-dashboard-screen.tsx`](./src/scenarios/search/search-dashboard-screen.tsx)
(and remove `liveCount` from
[`src/scenarios/search/dashboard-context.tsx`](./src/scenarios/search/dashboard-context.tsx)) into a
dedicated `LiveUpdates` component.

To apply this step's patch and inspect the changes in your IDE (or with `git diff`):

```bash
git apply diffs/exercise-2/02-localize-live-timer.diff
```

Verify this step:

- Record 3–4 seconds idle in React Native DevTools (**⚛️ Profiler** tab) or capture a short Argent
  React profile: `Live updates:` keeps incrementing once per second, while `SearchScreen`,
  `SummaryStrip`, and all 300 `ResultRow` components stop re-rendering on every tick.

### 3. Split Context and Pass Row State as Props

Split the single `DashboardContext` in
[`src/scenarios/search/dashboard-context.tsx`](./src/scenarios/search/dashboard-context.tsx) into
two narrow contexts (`SearchResultsContext` for `{ items, results }` and `DisplaySettingsContext`
for `{ density, setDensity }`), update
[`src/scenarios/search/search-controls.tsx`](./src/scenarios/search/search-controls.tsx) and
[`src/scenarios/search/search-dashboard-screen.tsx`](./src/scenarios/search/search-dashboard-screen.tsx)
to pass `query`/`onQueryChange`, `filters`/`onFiltersChange`, and `selection`/`onSelect` as props,
and update [`src/scenarios/search/results-list.tsx`](./src/scenarios/search/results-list.tsx) so
`ResultsList` passes `selected`, `density`, and `onSelect` directly to `ResultRow`.

To apply this step's patch and inspect the changes in your IDE (or with `git diff`):

```bash
git apply diffs/exercise-2/03-split-context-and-props.diff
```

Verify this step:

- Tap a result row on the search screen: `SearchBar`, `CategoryBar`, `DensityToggle`, and
  `SummaryStrip` drop to `0` renders, and only the 1–2 affected `Pressable` subtrees re-render
  (React Compiler still invokes the thin `ResultRow` wrapper `×300`, returning its cached
  `<Pressable>` for unchanged rows).
- Toggle density: `SearchBar`, `CategoryBar`, and `CategoriesPanel` no longer re-render.

### 4. Defer Search and Filter Updates with Transitions

In
[`src/scenarios/search/search-dashboard-screen.tsx`](./src/scenarios/search/search-dashboard-screen.tsx),
defer `query` with `useDeferredValue`, wrap filter updates in `useTransition`
(`startFilterTransition`), pass `deferredQuery` into `filterAndSort`, and render the `"Updating…"`
pending label (`testID="search-pending"`).

To apply this step's patch (edits only `search-dashboard-screen.tsx`) and inspect the changes in
your IDE (or with `git diff`):

```bash
git apply diffs/exercise-2/04-add-transitions.diff
```

Verify this step:

- Type quickly into the search input and tap category filters back to back: the input stays
  responsive while stale list renders are interrupted, `"Updating…"` appears, and the list dims
  until the final results commit.

### 5. Keep Tabs Mounted with `<Activity>`

In
[`src/scenarios/search/search-dashboard-screen.tsx`](./src/scenarios/search/search-dashboard-screen.tsx),
import `Activity` from `"react"` and replace conditional rendering of `<ResultsList />` and
`<CategoriesPanel />` with `<Activity mode={...}>` so both tabs stay mounted when switching between
**results** and **categories**.

To apply this step's patch (edits only `search-dashboard-screen.tsx`) and inspect the changes in
your IDE (or with `git diff`):

```bash
git apply diffs/exercise-2/05-keep-tabs-with-activity.diff
```

Verify this step:

- Switch `results` → `categories` → `results`: returning to **results** no longer unmounts and
  remounts all 300 `ResultRow` components.

### 6. Final Re-Profile and Compare with Baseline

1. Run TypeScript and ESLint checks:

    ```bash
    npx tsc --noEmit
    npx eslint src/scenarios/search/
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
    - `categories` → `results` tab-return remount commit (gone thanks to `<Activity>`).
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
    - Because the heavy row formatting work runs per `ResultRow` fiber, React transitions can yield
      between rows to accept new keystrokes/taps and abandon stale renders; the final committed
      render still runs the remaining work once you stop typing.
    - Argent's report may still print generic suggestions to add `React.memo` or `useMemo`. Do
      **not** follow those suggestions on components already marked `[React Compiler]`.

## What to Verify

- [ ] TypeScript (`tsc --noEmit`) and ESLint on `src/scenarios/search/` pass with zero errors and
      zero warnings.
- [ ] `SummaryStrip` now shows `[React Compiler]` in the React report and `Memo ✨` in DevTools.
- [ ] Comparing against your Exercise 1 baseline:
    - `react_render_ms` and `ResultRow` render counts drop sharply
    - Trailing `SummaryStrip` `state: useState` commits drop to `0`
    - Switching `categories` → `results` no longer triggers a remount commit
- [ ] Toggling density logs zero duplicate `[analytics] search_summary` events.

## Checkpoint Branch

- Full Module 4 solution: `git switch solution/module-4`
