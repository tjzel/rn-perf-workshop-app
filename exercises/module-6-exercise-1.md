# Module 6 — Exercise 1: Turn an Intermittent Freeze into a Two-Pass QA Test (D10)

Investigate an intermittent freeze report on `module-6`, find the smallest set of conditions that
reproduces it every time, and turn it into a repeatable Argent QA test that fails while the freeze
exists and passes twice in a row once it is fixed (Exercise 2).

## Production Ticket

> **Ticket:** "Users occasionally see a long freeze when opening Product Analytics right after
> returning to the app. QA cannot reproduce it with normal single taps from Catalog Feed."

## Compatible Targets

| Target                  | Status    | Notes                                                                       |
| ----------------------- | --------- | --------------------------------------------------------------------------- |
| iOS simulator           | Supported | Full Argent E2E recording, replay, and debugger logs                        |
| Physical iPhone         | Partial   | E2E recording and replay work (`--device <udid>`); `debugger-*` needs a sim |
| Android emulator        | Supported | Full Argent E2E recording, replay, and debugger logs                        |
| Physical Android device | Supported | Full Argent E2E and debugger logs; needs `adb reverse tcp:4600 tcp:4600`    |

## Setup

1. Switch to the Chapter 6 branch (no native rebuild needed—Metro reload only; if you start from a
   fresh clone, follow the Setup of Module 2 Exercise 1 first):

    ```bash
    git switch module-6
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
    run the same Argent MCP tool for you. Only recording the E2E test (Step 2) must be done by your
    coding agent.

4. Do **not** read the fix or native module code yet. Start from app behavior and exploratory
   testing.

## Steps

### 1. Find the Smallest Set of Conditions That Triggers the Freeze

Use your coding agent (with Argent MCP) or manual testing plus `argent run debugger-log-registry` to
test combinations around **`D10  Intermittent freeze when revisiting a screen`**
(`Catalog Feed → Product Analytics`) and the product detail screen:

1. **Payload and cache state:** Tap **Diagnostics & fixtures** at the bottom of the launcher, select
   **oversized** under `D10: Intermittent freeze when revisiting a screen — payload size`, and tap
   **Done** in the top-left corner to close the sheet. Test with both an empty cache (tap **Clear
   product cache**) and a populated cache (after visiting a few products).
2. **Timing between screens:** Test quick back-and-forth navigation between `/catalog` and
   `/catalog/product/[id]` (open a product, tap Back to `/catalog`, pause about `0.6–0.7 s` so the
   pop animation finishes, and open a product again within about 1.5 seconds—tapping immediately
   during the Back animation is ignored).
3. **Background / foreground lifecycle:** Send the app to the background and return to the
   foreground before re-opening Product Analytics.
4. Narrow down the smallest combination of these conditions that reproduces the freeze consistently.

### 2. Record `.argent/e2e/qa-detail-stale-cache-nav.yaml` Live

Do **not** tap manually during recording and do **not** write YAML from memory. Prompt your coding
agent (with Argent MCP connected) using the exact trigger sequence you found in Step 1:

> "Using Argent MCP live recording (`e2e-start-recording` → `e2e-add-step` →
> `e2e-finish-recording`), record a standalone QA E2E test saved as
> `.argent/e2e/qa-detail-stale-cache-nav.yaml` for `com.swmansion.workshopops`. Start with
> `restart-app` (`launch:`), open `open-diagnostics` and assert baseline fixtures before changing
> them, configure `<your trigger conditions>`, close Diagnostics with `testID="diagnostics-close"`
> and wait until it is hidden (a tap during the sheet's closing animation is lost), run
> `<your minimal navigation and lifecycle sequence from m6-d10>`, verify each screen change with a
> destination element check (`await: { visible: ... }`), and add real pass/fail checks (`await:` or
> `assert:`). Right after the re-entry tap, add a timed check: the product content must appear
> within 3000 ms; this check fails while the freeze exists. Record it as an `e2e-add-script` step
> that saves the current time, `await: { visible: { id: product-title } }`, and a second
> `e2e-add-script` step that fails when more than 3000 ms passed since the saved time. Record the
> cleanup as shutdown steps (`shutdown: true`) so it also runs when the timed check fails: restart
> the app, reset fixtures (`reset-fixtures` and `clear-product-cache`), and close Diagnostics
> (`diagnostics-close`). Use stable `testID`s (`m6-d10`, `open-diagnostics`,
> `fixture-payload-oversized`, `clear-product-cache`, `reset-fixtures`, `diagnostics-close`,
> `catalog-row-174`, `product-title`, `series-conversion`)."

Check that the saved YAML follows these rules:

1. Starts with `launch:` as the first non-`echo:`/`script:` step so the test owns app startup.
2. Checks baseline state before mutating and resets fixtures in `shutdown:` steps so repeated runs
   start clean, also after a failed run.
3. Uses stable `testID`s (never volatile counts or text).
4. Verifies every screen change with a destination element check (`await: { visible: ... }`). Note:
   avoid `await: { idle: true }` on screens with continuous animations or between the rapid back and
   re-open steps (waiting 7.5 s for `idle` will push re-entry past the 1.5-second window; use a
   short `0.6–0.7 s` pause after Back instead so the pop animation completes before tapping the
   row).
5. Uses real pass/fail checks (`await:` or `assert:`)—`echo:` and screenshots are only context, not
   verdicts.
6. Has a timed check right after the re-entry tap: the product content must appear within 3000 ms;
   this check fails while the freeze exists. The check is a `script:` step that saves the time,
   `await: { visible: { id: product-title } }`, and a `script:` step that fails when more than 3000
   ms passed. A `timeout:` on the `await:` alone does not catch the freeze: while the app cannot
   answer, Argent's read of the screen waits, and the read that returns after the freeze already
   finds `product-title`, so the step passes even with `timeout: 2000`. A shared script file for
   both steps can look like this (`.argent/e2e/reentry-timer.mjs`, called with
   `env: { TIMER: start }` and `env: { TIMER: check, LIMIT_MS: "3000" }`):

    ```js
    const limitMs = Number(process.env.LIMIT_MS);

    if (process.env.TIMER === "start") {
        output.reentryTapAt = Date.now();
    } else {
        const elapsedMs = Date.now() - output.reentryTapAt;
        console.log(`product content appeared ${elapsedMs} ms after the re-entry tap`);
        if (elapsedMs > limitMs) {
            throw new Error(`product content took ${elapsedMs} ms; the limit is ${limitMs} ms`);
        }
    }
    ```

    On `module-6` the check script fails while you record, and the recorder does not save a script
    step that fails. Record it with a limit that passes now (for example `LIMIT_MS: "60000"`), and
    after `e2e-finish-recording` change the value to `"3000"` in the YAML and run
    `argent e2e check .argent/e2e/qa-detail-stale-cache-nav.yaml`.

7. On Android, a `tap:` step first waits until two reads of the screen agree. In the reference runs
   on the Android emulator this made a `tap:` on `catalog-row-174` take 1.8–2.9 s, so the re-entry
   came later than 1.5 s after leaving the product and the freeze did not happen. On Android, record
   the re-entry tap as `gesture-tap` (a raw `tool:` step, which does not wait for the screen) at the
   center of `catalog-row-174` from `describe`, about 1 s after Back, and keep the `product-title`
   check after it.

### 3. Run the Test Twice in a Row

1. Before **run 1**, reset Argent's device server scoped only to your device so no warm state hides
   a bug:

    ```bash
    argent run stop-all-simulator-servers --devices "$ARGENT_UDID"
    ```

2. Run **run 1** from your terminal (no LLM in the loop):

    ```bash
    argent e2e run qa-detail-stale-cache-nav --device "$ARGENT_UDID"
    ```

3. Run **run 2** right away with no manual cleanup in between:

    ```bash
    argent e2e run qa-detail-stale-cache-nav --device "$ARGENT_UDID"
    ```

4. On `module-6` the freeze is not fixed yet, so both runs must fail, and only at the timed check:
   every earlier step and every `shutdown:` step passes. If a run passes, the trigger did not happen
   (usually the re-entry tap came later than 1.5 s after leaving the product); fix the timing, not
   the limit.
5. Fix any flaky selector without weakening your checks, and keep this verified YAML for Exercise 2,
   where it must pass twice in a row after the fix.

## What to Verify

- [ ] You narrowed down the smallest combination of payload/cache state, navigation timing, and
      background/foreground steps that reliably reproduces the freeze.
- [ ] `.argent/e2e/qa-detail-stale-cache-nav.yaml` starts with `launch:`, checks baseline fixtures
      first, uses stable `testID`s, verifies each navigation with `await: { visible: ... }`, has the
      timed check after the re-entry tap, and resets fixtures in `shutdown:` steps.
- [ ] After resetting the simulator server, running `qa-detail-stale-cache-nav` twice in a row fails
      both times at the timed check, with no manual cleanup in between. The test must fail before
      the fix and pass after it (Exercise 2).

### Reference media (iOS simulator and Android emulator)

Captured on an iOS simulator and an Android emulator (Debug builds) on a heavily loaded machine;
values on your machine will differ. File details:
[`media/module-6/exercise-1/MANIFEST.md`](media/module-6/exercise-1/MANIFEST.md).

<img src="media/module-6/exercise-1/module-6-exercise-1-diagnostics-oversized.png" alt="Diagnostics sheet with the oversized payload fixture selected" width="280">

The Diagnostics sheet with the `oversized` payload fixture selected. The freeze needs this fixture,
a re-entry into a product less than 1500 ms after leaving it, and the first cache write since the
app came to the foreground. A tap on the catalog row during the Back animation is ignored; the
reference runs waited about 0.7 s after Back.

Timed check in the reference runs (product content after the re-entry tap, measured by the two
script steps; 3 runs before the fix, 5 runs after it including the two-run check):

| Target           | Before: median, mean, standard deviation | After: median, mean, standard deviation |
| ---------------- | ---------------------------------------- | --------------------------------------- |
| iOS simulator    | 4378 ms, 4364.3 ms, 65.6 ms (all fail)   | 629 ms, 625.6 ms, 11.0 ms (all pass)    |
| Android emulator | 4104 ms, 4455.0 ms, 770.0 ms (all fail)  | 1380 ms, 1463.2 ms, 170.2 ms (all pass) |

On the Android emulator each read of the screen is slower, so the measured time after the fix is
higher than the time the content needs to appear. In exploratory runs on the same emulator the
after-fix time reached 2750 ms once, which is why the limit is 3000 ms and not 2000 ms.
