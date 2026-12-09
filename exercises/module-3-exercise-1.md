# Module 3 — Exercise 1: Tell a Main-Thread Freeze from a JS-Thread Freeze (D6)

Tell two freeze types apart on `Order Sync & Checkout` (`/checkout`) using only the on-screen thread
indicators and profiler thread states, before opening any source file.

## Compatible Targets

| Target                  | Status      | Notes                                                                            |
| ----------------------- | ----------- | -------------------------------------------------------------------------------- |
| iOS simulator           | Supported   | Full Argent React + Native profiling and Xcode Instruments                       |
| Physical iPhone         | Manual only | Use Xcode Instruments + RN DevTools directly (Argent profilers need a simulator) |
| Android emulator        | Supported   | Open saved `.pftrace` in Perfetto UI for the `main` lock wait                    |
| Physical Android device | Supported   | Realistic flash I/O for `stall-main`; needs `adb reverse tcp:4600 tcp:4600`      |

## Setup

1. Switch to the Chapter 3 branch (no native rebuild needed when coming from `module-2`):

    ```bash
    git switch module-3
    ```

2. Make sure the local backend (`PORT=4600 npm run server`) and the Expo Development build are
   running.
3. List your devices in Argent and export your device ID (`udid` on iOS simulator, `serial` on
   Android) so every `argent run` command below picks your device automatically:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you.

## Steps

### 1. Trigger the Main-Thread Freeze

1. In the app, open the exercise scenario screen
1. Start both Argent profilers in your terminal (or start recording in Perfetto / Instruments):

    ```bash
    argent run react-profiler-start
    argent run native-profiler-start
    ```

1. Tap **Main-thread freeze**.
1. Right away, try scrolling the screen a little (a few lines) while the freeze is running, and
   watch both thread indicators.
1. Wait until the `Checkout:` status line on screen shows `session ok` (the status line directly
   under **JS freeze** stays empty for this button). Stop the React profiler **first**, then the
   native profiler (native trace export can take minutes on a busy machine, so stopping React first
   keeps the React recording short):

    ```bash
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d6-main-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > d6-main-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > d6-main-combined.md
    ```

1. Inspect the results.

### 2. Trigger the JS-Thread Freeze

1. In the app, open the exercise scenario screen
1. Start a fresh profile:

    ```bash
    argent run react-profiler-start
    argent run native-profiler-start
    ```

1. Tap **JS freeze**.
1. Right away, scroll the screen up and down a little during the 3-second freeze, and watch both
   thread indicators.
1. Wait until the status line directly under the **JS freeze** button shows
   `JS busy 3000 ms, checksum <number>`, then stop the React profiler first, stop the native
   profiler, and run the reports:

    ```bash
    argent run react-profiler-stop
    argent run native-profiler-stop
    argent run react-profiler-analyze --project_root "$PWD" | tee >(jq -r .report > d6-js-react.md) | jq 'del(.report)'
    argent run native-profiler-analyze | tee >(jq -r .report > d6-js-native.md) | jq 'del(.report)'
    argent run profiler-combined-report > d6-js-combined.md
    argent run profiler-cpu-query --mode top_functions
    ```

    Open `d6-js-react.md` / `d6-js-native.md` / `d6-js-combined.md` (or `"reportFile"` in your
    editor) and inspect the `top_functions` output above. You can also drop
    `"sessionFiles.cpuProfile"` (`_cpu.json`) into [speedscope.app](https://www.speedscope.app).

1. Inspect the results.

## What to Verify

### Main-thread freeze

- [ ] **iOS (Xcode Instruments / Argent native report):** A hang covers the full freeze with no
      `main` CPU samples inside it, while a background thread runs `OrderStore.persistOrders` during
      that same window.
- [ ] **Android (Perfetto UI):** `main` stays in state `S` (Sleeping) for the whole freeze under a
      `monitor contention with owner SyncWorker` slice in `OrderStore.readSession`. _(Argent's
      native report does not flag this hang because `main` draws no frames while blocked.)_

### JS-thread freeze

- [ ] In React Native DevTools (**Performance**) and your `top_functions` query, the JS thread
      (`mqt_v_js` on Android, `com.facebook.react.runtime.JavaScript` on iOS) is saturated with
      `runJsWork` at ~3,000 ms self time.
