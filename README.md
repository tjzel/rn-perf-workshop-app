# Workshop Ops — Module 4

Expo SDK 58 / React Native 0.88.1 / React 19.3.0 app for Module 4 of the React Native Performance &
Debugging Workshop.

## Exercises

- [EXERCISE1.md](./EXERCISE1.md)
- [EXERCISE2.md](./EXERCISE2.md)

## Install and Build

1. Install dependencies:

    ```bash
    npm install
    ```

2. Start the local backend in one terminal:

    ```bash
    PORT=4600 npm run server
    ```

3. Build and run the Expo Development build (Expo Go is not supported):

    ```bash
    # iOS simulator
    EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios

    # Android emulator (for a USB device, run: adb reverse tcp:4600 tcp:4600 and use http://localhost:4600)
    EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android
    ```

    If `pod install` fails during `expo run:ios` with
    `Unicode Normalization not appropriate for ASCII-8BIT`, run
    `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8` in the same terminal and build again.

## Viewing Profiling Artifacts

| Artifact                                                | Where to open it                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Markdown reports (`reportFile` / `.md`)                 | Open in your editor (Markdown preview), or read directly in chat when using Argent MCP.                 |
| iOS native trace (`traceFile`, `.trace`)                | Run `open <traceFile>` to inspect Time Profiler flamegraphs and Hangs in **Xcode Instruments**.         |
| Android native trace (`traceFile`, `.pftrace`)          | Open in **Perfetto UI** at [ui.perfetto.dev](https://ui.perfetto.dev) (or **Android Studio Profiler**). |
| JS CPU profile (`sessionFiles.cpuProfile`, `_cpu.json`) | Drop into [speedscope.app](https://www.speedscope.app) or open in Chrome DevTools / VS Code.            |
| Screen recording (`.mp4`)                               | Run `open <path>.mp4` on macOS (or any video player).                                                   |

## Next Module

Checkpoint branches for this module: `step/module-4-d4-compiler-bailout-effect` and
`solution/module-4`.

When you finish Module 4, switch to the next chapter branch (no native rebuild needed—Metro reload
only):

```bash
git switch module-5
```
