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

`.github/workflows/android-build.yml` builds an installable Android APK when a `v*` release is published, or by manual dispatch, (release only) and uploads it as a workflow artifact.

To sign release APKs with your own keystore, add these repository secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

## Backend

1. Server: `cd server`, copy `.env.example` to `.env`, set `MONGODB_URI`, then `npm install && npm start`.
2. SSE Accounts: add a public client (PKCE) with redirect `sse.world.connect://oauth/callback`.
3. Set `CLIENT_ID` and `SOCKET_URL` in `src/config.ts`.
4. App: `npx expo install expo-auth-session expo-web-browser expo-secure-store expo-crypto expo-image-picker && npm install socket.io-client`, commit the lock file, then `build the APK with GitHub Actions, or run `npx expo run:android`` (Expo Go cannot use the login redirect).

Shared socket hub: use `server/module.mjs` as your `chatly` module and add `mongodb` and `MONGODB_URI` to the hub.
