# Module 3 — Exercise 2: Find and Fix SQLite Lock Contention (D5)

Find both sides of the SQLite write-lock freeze on `/checkout`, fix the native Expo module
(`modules/order-storage`), rebuild the native dev client, and confirm the Main-thread hang is gone.

## Compatible Targets

| Target                  | Status      | Notes                                                                                |
| ----------------------- | ----------- | ------------------------------------------------------------------------------------ |
| iOS simulator           | Supported   | Fast SSD may finish too quickly; raise `syncRows` to `20000` in Diagnostics if so    |
| Physical iPhone         | Manual only | Use Xcode Instruments directly (Argent `native-profiler-start` requires a simulator) |
| Android emulator        | Supported   | Open saved `.pftrace` in Perfetto UI for the `main` lock wait                        |
| Physical Android device | Supported   | Real flash I/O makes SQLite `fsync` freezes clear; needs `adb reverse tcp:4600`      |

## Setup

1. Stay on branch `module-3` with the local backend running (`PORT=4600 npm run server`).
2. Make sure `ARGENT_UDID` is exported in your terminal:

    ```bash
    argent run list-devices
    export ARGENT_UDID=<your-device-id>
    ```

    You can run every `argent run ...` command below in your terminal, or ask your coding agent to
    run the same Argent MCP tool for you. Only recording a new E2E test (Step 1) must be done by
    your coding agent.

3. In the app, tap **`D5  SQLite lock blocking the Main thread`** (`Order Sync & Checkout`).
4. Optional on fast Mac simulators: if the freeze finishes too fast on your SSD, tap **Diagnostics &
   fixtures** at the bottom of the launcher and select a higher row count under
   `D5: SQLite lock blocking the Main thread — sync batch rows` (for example `20000`).

## Steps

### 1. Record a Repeatable Baseline E2E Flow

Split launching the app from triggering the freeze. A flow that starts with `launch:` restarts the
app, and a native profiler started before the restart loses the new process. The interaction
fragment only taps **Main-thread freeze** (`testID="stall-main"`), which automatically runs **Sync
order history** and then triggers **Place order**.

1. Prompt your coding agent (with Argent MCP connected) to record two E2E files live (do **not** tap
   the app manually during recording):

    > "Using Argent MCP live recording (`e2e-start-recording` → `e2e-add-step` →
    > `e2e-finish-recording`), record two E2E files for `com.swmansion.workshopops`:
    >
    > 1. Standalone setup `.argent/e2e/m3-d5-open.yaml`: `restart-app` (`launch:`), wait for
    >    `testID="m3-d5"`, tap `m3-d5`, and wait for `testID="sync-orders"` and the text
    >    `"SQLite journal_mode="`.
    > 2. Interaction fragment `.argent/e2e/m3-d5-freeze.yaml` (no `launch:`; set the open flow as
    >    `executionPrerequisite`): wait for `testID="sync-orders"`, tap `testID="stall-main"`, and
    >    wait up to 60 s (`timeout: 60000`) until the text `"session ok"` appears.
    >
    > Wait on elements, not on `idle: true`. If any tap records as brittle coordinates, replace it
    > with `tap: { id: ... }` using the element's `testID`. Do not write YAML from memory."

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

    - **How to view:** Open `d5-baseline-native.md` (or the `"reportFile"` path printed without
      `jq`) in your editor, and read `hang_stacks` / `thread_breakdown` directly in your terminal
      (pipe `| less` if long).
    - **Android:** Argent's native report does not list this hang (see Step 2). Open the `.pftrace`
      path printed in `"traceFile"` by `native-profiler-stop` in
      [ui.perfetto.dev](https://ui.perfetto.dev) (or capture a Perfetto trace with Atrace userspace
      annotations for `com.swmansion.workshopops` to see `"OrderStore.persistOrders"`,
      `"OrderStore.readSession"`, and `"OrderSync"`).
    - **iOS:** Open the `.trace` path printed in `"traceFile"` by `native-profiler-stop` directly in
      Xcode Instruments (`open <traceFile>`), or record separately in Instruments (**Time
      Profiler**, **Hangs**, **Animation Hitches**, and **Points of Interest** for subsystem
      `com.swmansion.workshopops`).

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

### 3. Fix `modules/order-storage`

Edit the native module for your platform (or both):

- **iOS:** `modules/order-storage/ios/OrderStorageModule.swift`
- **Android:**
  `modules/order-storage/android/src/main/java/expo/modules/orderstorage/OrderStorageModule.kt`

Make three changes:

1. **Enable SQLite WAL mode** (plus a separate read connection + `readLock` on iOS;
   `database.enableWriteAheadLogging()` on Android). _(Optional: you can also test
   `PRAGMA synchronous = NORMAL`; the reference checkpoint keeps `FULL`.)_
2. **Wrap the batch insert in one transaction** (`BEGIN IMMEDIATE` / `COMMIT` on iOS;
   `beginTransaction()` / `setTransactionSuccessful()` / `endTransaction()` on Android).
3. **Move `readCachedSession` off the Main thread** by removing `.runOnQueue(.main)` /
   `.runOnQueue(Queues.MAIN)` and letting `readSession()` read without waiting on `connectionLock`.

For the exact before/after code and standalone `.diff` patches for both platforms, see
[module-3-exercise-2-diff.md](./module-3-exercise-2-diff.md). To apply all patches at once:

```bash
git apply exercises/diffs/module-3-exercise-2/01-ios-order-storage.diff exercises/diffs/module-3-exercise-2/02-android-order-storage.diff
```

### 4. Rebuild the Native App and Re-Measure

Fast Refresh does **not** pick up Swift or Kotlin changes. Rebuild the Expo dev build:

```bash
# iOS simulator
EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios

# Android emulator
EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android
```

1. Open `/checkout` and check that the `SQLite journal_mode=` line shows `journal_mode=wal`
   (`synchronous=1` if you changed it to `NORMAL`, or `synchronous=2` if you kept `FULL`).
2. Re-run the exact same flow under the native profiler:

    ```bash
    argent e2e run m3-d5-open --device "$ARGENT_UDID"
    argent run native-profiler-start
    argent e2e run m3-d5-freeze --device "$ARGENT_UDID"
    argent run native-profiler-stop
    argent run native-profiler-analyze | tee >(jq -r .report > d5-after-native.md) | jq 'del(.report)'
    argent run profiler-stack-query --mode hang_stacks --hang_index 0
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

- [ ] After rebuilding, `/checkout` shows `journal_mode=wal`.
- [ ] Running **Main-thread freeze** (or `m3-d5-freeze`) completes much faster: `Sync:` drops
      sharply (one transaction instead of one `fsync` per row) and `Checkout:` waits only a few
      milliseconds instead of seconds.
- [ ] In your post-fix native trace (Instruments / Argent `hang_stacks` on iOS; Perfetto UI on
      Android), the `main` thread lock-contention hang inside `OrderStore.readSession` is gone
      compared to your baseline.

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-3/exercise-2/MANIFEST.md`](media/module-3/exercise-2/MANIFEST.md).

|                          | Before (`module-3`)                                                                                                                                                                          | After (`step/module-3-d5-sqlite-lock-contention`)                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS (Instruments)        | <img src="media/module-3/exercise-2/module-3-exercise-2-ios-before-instruments.png" alt="Instruments Hangs track with a Severe Hang before the fix" width="380">                             | <img src="media/module-3/exercise-2/module-3-exercise-2-ios-after-instruments.png" alt="Instruments Hangs track with no data after the fix" width="380"> |
| Android (Android Studio) | <img src="media/module-3/exercise-2/module-3-exercise-2-android-before-android-studio.png" alt="Android Studio, OrderStore.readSession under monitor contention before the fix" width="380"> | <img src="media/module-3/exercise-2/module-3-exercise-2-android-after-android-studio.png" alt="Android Studio, main thread after the fix" width="380">   |

Videos (left before, right after, aligned on the tap):
[iOS](media/module-3/exercise-2/module-3-exercise-2-ios-before-after.mp4),
[Android](media/module-3/exercise-2/module-3-exercise-2-android-before-after.mp4).

- iOS before: 6000 rows synced in 3151 ms, checkout waited 3048 ms; the Hangs track shows a Severe
  Hang (3048 ms).
- iOS after: synced in 204 ms, checkout waited 4 ms; the Hangs track shows "No Data".
- Android before: 8000 rows synced in 13830 ms, checkout waited 13817 ms; `OrderStore.readSession`
  takes 13.82 s wall and 745 µs CPU, under `monitor contention with owner SyncWorker`.
- Android after: synced in 4723 ms, checkout waited 8 ms; the longest main-thread event is 13.28 ms.

## Checkpoint Branch

To inspect or switch to the clean D5 fix before Exercise 3:

```bash
git switch step/module-3-d5-sqlite-lock-contention
```

Rebuild the native app (`npx expo run:ios` or `npx expo run:android`) after switching because native
code changed.
