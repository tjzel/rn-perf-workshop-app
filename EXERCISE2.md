# Module 3 — Exercise 2: Investigate and Fix the Checkout Freeze

Profile the checkout freeze on a Release build, inspect the native trace, and fix the underlying
native bottleneck in two steps.

## Setup

1. Stay on branch `module-3` with the local backend running (`PORT=4600 npm run server`) and the
   **Release** build installed (if you did not build it at the end of Exercise 1, run
   `npm run ios:release` or `npm run android:release` now).
2. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you. Only recording a new E2E test (Step 1) must be done by
    your coding agent.

3. In the app, tap **Checkout freeze during sync** (`Order Sync & Checkout`).
4. Optional on fast Mac simulators: if the freeze finishes too fast on your SSD, tap **Diagnostics &
   fixtures** at the bottom of the launcher and select a higher row count under **Order sync batch
   rows** (for example `20000`).

## Steps

### 1. Record a Repeatable Baseline E2E Flow

Split launching the app from triggering the freeze. A flow that starts with `launch:` restarts the
app, and a native profiler started before the restart loses the new process. The interaction
fragment taps **Sync order history** (`testID="sync-orders"`), waits until `"Sync"` appears on the
progress label (**Place order** becomes enabled once SQLite starts writing), and then taps **Place
order** (`testID="place-order"`).

1. Prompt your coding agent (with Argent MCP connected) to record two E2E files live (do **not** tap
   the app manually during recording):

    ```text
    Using Argent MCP live recording (e2e-start-recording -> e2e-add-step -> e2e-finish-recording), record two E2E files for com.swmansion.workshopops:

    1. Standalone setup .argent/e2e/m3-d5-open.yaml: restart-app (launch:), wait for testID="m3-d5", tap m3-d5, and wait for testID="sync-orders" and the text "SQLite journal_mode=".
    2. Interaction fragment .argent/e2e/m3-d5-freeze.yaml (no launch:; set the open flow as executionPrerequisite): wait for testID="sync-orders", tap testID="sync-orders", wait until the text "Sync" appears (matching "Syncing..." or "Sync complete" so place-order is enabled), tap testID="place-order", and wait up to 60 s (timeout: 60000) until the text "session ok" appears.

    Wait on elements, not on idle: true. If any tap records as brittle coordinates, replace it with tap: { id: ... } using the element's testID. Do not write YAML from memory.
    ```

2. Replay both files from your terminal:

    ```bash
    argent e2e run m3-d5-open --device "$ARGENT_UDID"
    argent e2e run m3-d5-freeze --device "$ARGENT_UDID"
    ```

3. Capture a baseline native profile:

    ```bash
    argent e2e run m3-d5-open --device "$ARGENT_UDID"
    argent run native-profiler-start
    argent e2e run m3-d5-freeze --device "$ARGENT_UDID"
    argent run native-profiler-stop
    argent run native-profiler-analyze | tee >(jq -r .report > d5-baseline-native.md) | jq 'del(.report)'
    argent run profiler-stack-query --mode thread_breakdown
    ```

4. Inspect the results.

### 2. Find Both Sides of the Lock in the Trace

Before editing code, confirm both threads in your trace:

- **Blocked thread (`main`):**
    - **Android (Perfetto):** `main` stays in state `S` (Sleeping) for the whole freeze under a
      `monitor contention with owner SyncWorker` slice inside `OrderStore.readSession`.
    - **iOS (Argent / Time Profiler):** A hang covers the whole freeze with no `main` CPU samples
      inside it (these tools sample only running threads, so the waiting call does not appear as a
      stack).
- **Lock owner (`SyncWorker`):** Running unbatched SQLite inserts:
    - **Android:** `SyncWorker` thread inside `SQLiteConnection` / `OrderStore.insertUnbatched`.
    - **iOS:** `OrderStore.persistOrders` → `sqlite3_step` → `unixSync` → `fsync`. The worker thread
      has no readable name in Argent's report (a GCD queue label is not a thread name); find it by
      this stack.

### 3. Supposed Fix: Move `readCachedSession` off the Main Thread

Edit the native module for your platform, apply this batch and inspect the changes in your IDE (or
with `git diff`):

```bash
git apply diffs/exercise-2/01-ios-off-main.diff diffs/exercise-2/02-android-off-main.diff
```

1. Native Swift or Kotlin changes require a rebuild. Rebuild the **Release** app:

    ```bash
    # iOS simulator
    npm run ios:release

    # Android emulator (for a USB device, prefix with EXPO_PUBLIC_API_URL=http://localhost:4600)
    npm run android:release
    ```

2. Re-run the exact same flow under the native profiler:

    ```bash
    argent e2e run m3-d5-open --device "$ARGENT_UDID"
    argent run native-profiler-start
    argent e2e run m3-d5-freeze --device "$ARGENT_UDID"
    argent run native-profiler-stop
    argent run native-profiler-analyze | tee >(jq -r .report > d5-supposed-fix-native.md) | jq 'del(.report)'
    argent run profiler-stack-query --mode thread_breakdown
    ```

3. Inspect the trace: the Main-thread freeze is gone, but `OrderStore.readSession` and
   `OrderStore.persistOrders` are still blocking each other across two background threads, so
   `Checkout:` still waits for seconds. Moreover, the blocking thread is mostly waiting on IO
   operations.

### 4. Actual Fix: Enable WAL (Write-Ahead Logging) Mode, Batch Inserts, and Remove Read Contention

Edit the same native module files to remove the lock contention and per-row `fsync` overhead, apply
this second batch and inspect the changes in your IDE (or with `git diff`):

```bash
git apply diffs/exercise-2/03-ios-wal-and-transaction.diff diffs/exercise-2/04-android-wal-and-transaction.diff
```

### 5. Rebuild the Release App and Compare Against Baseline

Rebuild the **Release** app again so the second native change takes effect:

```bash
# iOS simulator
npm run ios:release

# Android emulator (for a USB device, prefix with EXPO_PUBLIC_API_URL=http://localhost:4600)
npm run android:release
```

1. Open `/checkout` and check that the `SQLite journal_mode=` line shows `journal_mode=wal`.
2. Re-run the exact same flow under the native profiler:

    ```bash
    argent e2e run m3-d5-open --device "$ARGENT_UDID"
    argent run native-profiler-start
    argent e2e run m3-d5-freeze --device "$ARGENT_UDID"
    argent run native-profiler-stop
    argent run native-profiler-analyze | tee >(jq -r .report > d5-after-native.md) | jq 'del(.report)'
    argent run profiler-stack-query --mode thread_breakdown
    ```

    Open `d5-after-native.md` (and open `"traceFile"` in `open <traceFile>` on iOS or
    [ui.perfetto.dev](https://ui.perfetto.dev) on Android).

3. Compare against your baseline session by reloading it from disk and running the display commands
   (`profiler-load` restores the session into memory without printing a report):

    ```bash
    argent run profiler-load --mode list
    argent run profiler-load --mode load_native --session_id <baseline-session-id>
    argent run native-profiler-analyze | tee >(jq -r .report > d5-baseline-reloaded.md) | jq 'del(.report)'
    argent run profiler-stack-query --mode hang_stacks --hang_index 0
    ```

## What to Verify

- [ ] After the **Supposed Fix** (Step 3), the Main-thread UI freeze is gone, but two background
      threads still contend on `connectionLock` and `Checkout:` still waits for seconds.
- [ ] After the **Actual Fix** (Step 4–5), `/checkout` shows `journal_mode=wal`, `Sync:` drops
      sharply (one transaction instead of one `fsync` per row), and `Checkout:` completes in a few
      milliseconds instead of seconds.

## Prepare for Exercise 3 (Debug Build)

Exercise 3 attaches the React/JS CPU profiler over Metro, so switch back to the **Debug** dev build
now so it finishes compiling before Exercise 3 starts:

```bash
# iOS simulator
npx expo run:ios

# Android emulator (for a USB device, run: adb reverse tcp:4600 tcp:4600 and prefix with EXPO_PUBLIC_API_URL=http://localhost:4600)
npx expo run:android
```
