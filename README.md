# SSE Connect (`sse.world.connect`)

React Native + Expo (SDK 52) + NativeWind v4 mobile chat app.

## Setup & Run

```bash
npm install
npx expo start
```

Press `a` for Android, `i` for iOS, or scan the QR code with Expo Go.

## Type Checking

```bash
npm run typecheck
```

## Android GitHub Actions Builder

`.github/workflows/android-build.yml` builds an installable Android APK on pushes to `main` or manual dispatch (`release` or `debug`) and uploads it as a workflow artifact.

To sign release APKs with your own keystore, add these repository secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
