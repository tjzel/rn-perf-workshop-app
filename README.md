# Workshop App (React Native Performance & Debugging Workshop)

Built on Expo SDK 58 / React Native 0.88.1 / React 19.3.0.

## Setup

1. Run `npm i` to install all dependencies.
2. Build a development build (Expo Go is not supported):
    - iOS: `EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios`
    - Android: `EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android` (for a physical USB
      Android device, run `adb reverse tcp:4600 tcp:4600` and use `http://localhost:4600`)

If `pod install` fails during `expo run:ios` with
`Unicode Normalization not appropriate for ASCII-8BIT`, run
`export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8` in the same terminal and build again.

## Workshops

During the workshops we'll be going through several branches, from `module-2` up to `module-6`. They
contain the same native setup, so building `main` ahead of time gets you ready for the workshop.

## Run

1. Start the local backend: `PORT=4600 npm run server`. It generates deterministic full-resolution
   product PNGs into `server/.cache/` on first start.
2. Development build:
    - iOS: `EXPO_PUBLIC_API_URL=http://localhost:4600 npx expo run:ios`
    - Android: `EXPO_PUBLIC_API_URL=http://10.0.2.2:4600 npx expo run:android`
3. Production build:
    - iOS: `npm run ios:release`
    - Android: `npm run android:release`
