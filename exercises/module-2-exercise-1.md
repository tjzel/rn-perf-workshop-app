# Module 2 — Exercise 1: Reproduce a Sentry Issue Locally with Argent

Turn a Sentry issue into a repeatable local E2E test, a screen recording, and a saved React + Native
profile, then read the captured reports and raw traces.

**Target defect:** **D3 (Shared Context re-rendering all rows)** on `/search`. Just investigate this
time, we'll fix it later.

## Compatible Targets

| Target                  | Status        | Notes                                                                        |
| ----------------------- | ------------- | ---------------------------------------------------------------------------- |
| iOS simulator           | Supported     | Full Argent E2E, video, and React + Native profiling                         |
| Physical iPhone         | Not supported | Argent React/Native profilers and debugger require an iOS simulator          |
| Android emulator        | Supported     | `argent e2e run` can time out on slow emulators; use iOS or physical Android |
| Physical Android device | Supported     | Needs `adb reverse tcp:4600 tcp:4600`                                        |

## Setup

1. Switch to the Chapter 2 branch:

    ```bash
    git switch module-2
    ```

2. Start the local backend in one terminal:

    ```bash
    PORT=4600 npm run server
    ```

3. Build and start the Expo Development build on an iOS simulator or an Android emulator/device:

    ```bash
    # iOS simulator
    EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios

    # Android emulator (for a USB device, run: adb reverse tcp:4600 tcp:4600 and use http://localhost:4600)
    EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android
    ```

    If `pod install` fails during `expo run:ios` with
    `Unicode Normalization not appropriate for ASCII-8BIT`, run
    `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8` in the same terminal and build again.

4. Optional: list your devices in Argent and export `ARGENT_UDID` (`udid` on iOS simulator, `serial`
   on Android) if you want to replay the recorded E2E flows from your terminal in Step 2:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    On iOS, Argent React profiling, JS debugging, and `native-profiler-start` work on a simulator
    only (not a physical iPhone).

## Steps

### 1. Hand the Exported Sentry JSON to Your Coding Agent

Pass `sentry-exports/d3-search-js-hang-issue.json` straight to your coding agent with Argent MCP
connected, and keep one fact clear in your prompt: **Sentry does not show which React components
re-rendered or why**. Tell the agent to reproduce and profile locally with Argent rather than
guessing from Sentry alone:

> "Read the exported D3 Sentry issue in `sentry-exports/d3-search-js-hang-issue.json` (for
> `/search`, launched from `Home` via `testID="m2-d3"`). Sentry shows a JS thread hang with `0`
> frozen UI frames, but does not show which React components re-rendered or why.
>
> Using Argent MCP for `com.swmansion.workshopops` (pick the booted simulator/emulator via
> `list-devices`):
>
> 1. Record two split E2E files live (`e2e-start-recording` → `e2e-add-step` →
>    `e2e-finish-recording`, never from memory):
>     - `.argent/e2e/m2-repro-d3-open.yaml`: `restart-app` (`launch:`), wait for `testID="m2-d3"`,
>       tap `m2-d3`, wait for `testID="search-input"`.
>     - `.argent/e2e/m2-repro-d3-type.yaml` (no `launch:`; set `executionPrerequisite` to a short
>       free-text note such as "m2-repro-d3-open has run"): wait for `testID="search-input"`, type
>       `"drill 4"` into `search-input`, check text, type `" pro"` into `search-input`, check text.
>       Do not wait for `idle: true` on `/search` (its 1-second counter never settles).
> 2. Replay both files deterministically with `argent e2e run` to verify reproduction.
> 3. Capture a **separate** screen video: replay `m2-repro-d3-open` first so `/search` starts clean,
>    then run `screen-recording-start` (`timeLimitSeconds: 75`) → replay `m2-repro-d3-type` →
>    `screen-recording-stop`. Never record video while profiling.
> 4. In a separate pass with video off, open `/search` (`m2-repro-d3-open`), run
>    `react-profiler-start` + `native-profiler-start`, replay `m2-repro-d3-type`, stop React
>    **first** and then Native, and run `react-profiler-analyze`, `native-profiler-analyze`,
>    `profiler-combined-report`, `profiler-commit-query` (`render_counts`, `cascade_tree`,
>    `by_index`), and `profiler-cpu-query` (`component_cpu`).
> 5. Summarize at least two concrete root-cause facts Sentry did not show, and print the saved
>    `reportFile`, `sessionFiles.cpuProfile` (`_cpu.json`), `traceFile`, and `.mp4` paths."

Notes:

- Do **not** tap the app manually while the agent records the E2E files.
- If Metro runs on a port other than `8081`, tell your agent the Metro port so it passes
  `port: <metro-port>` to `react-profiler-*` and `profiler-*-query`.

### 2. Re-Run the Recorded E2E Flows Directly

Once your agent has recorded the two YAML files, you can replay them anytime from the terminal with
no LLM in the loop:

```bash
argent e2e run m2-repro-d3-open --device "$ARGENT_UDID"
argent e2e run m2-repro-d3-type --device "$ARGENT_UDID"
```

### 3. Open the Saved Reports, Traces, and Video

Your agent summarizes the Markdown reports directly in chat and prints the paths to the saved
artifacts. Open any file directly to inspect the raw capture:

| File                              | How to open it                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Markdown report (`reportFile`)    | Open in your editor (Markdown preview).                                             |
| iOS native trace (`.trace`)       | Run `open <traceFile>` to inspect Time Profiler and Hangs in **Xcode Instruments**. |
| Android native trace (`.pftrace`) | Open in **Perfetto UI** at [ui.perfetto.dev](https://ui.perfetto.dev).              |
| JS CPU profile (`_cpu.json`)      | Drop into [speedscope.app](https://www.speedscope.app) or open in Chrome / VS Code. |
| Screen recording (`.mp4`)         | Run `open <path>.mp4` on macOS.                                                     |

_(For CLI report formatting flags used in Modules 3–6, see `README.md`.)_

## What to Verify

- [ ] Both E2E flows (`m2-repro-d3-open.yaml` and `m2-repro-d3-type.yaml`) pass cleanly when
      replayed.
- [ ] In the screen recording (captured separately from profiling), typing in `/search` visibly lags
      while the UI-thread indicator keeps moving.
- [ ] Your React report and commit/CPU queries prove at least two root-cause facts that Sentry did
      not show (for example, `ResultRow` re-rendering ~300 times because of `context changed`, and
      `SearchScreen` JS CPU time per keystroke).
