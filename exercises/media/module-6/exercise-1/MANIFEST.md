# Module 6 Exercise 1 reference media

### module-6-exercise-1-diagnostics-oversized.png

- Guide / step: Exercise 1, Step 1.1 (payload and cache state).
- What is visible: the "Diagnostics & fixtures" sheet with "Done" top left; section "D10:
  Intermittent freeze when revisiting a screen — payload size" with `oversized` selected (dark
  chip); API latency `250` selected; "Clear product cache", "Reset fixtures"; "API:
  http://localhost:8082 (launch)" (the port depends on the local setup; the guide uses 4600);
  "Sentry environment: staging-full (launch)"; "Product cache entries: 0".
- Look for: `oversized` must be selected before the trigger; it resets to `normal` on every app
  restart.
- Captured with the Argent `screenshot` tool (scale 0.5).
