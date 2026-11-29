# External service setup

NUSA needs five external pieces. None of them requires a computer: everything below can be done from a phone browser.

## 1. PostgreSQL

Create a managed PostgreSQL 14+ database (Neon, Supabase, Railway, Render, a VPS, etc.) and copy its connection string into `DATABASE_URL`. The server container applies migrations on start (`prisma migrate deploy`).

For tests, use a **separate, empty** database and put its URL in `TEST_DATABASE_URL`. The tests truncate all tables.

## 2. Server hosting (HTTPS)

Build and run the container from the repository root:

```bash
docker build -f apps/server/Dockerfile -t nusa-server .
```

Any host that runs a Dockerfile and provides HTTPS works (Railway, Render, Fly.io, a VPS behind Caddy/nginx). Set the server environment variables from the README, set `TRUST_PROXY=1` behind a platform load balancer, and mount a persistent volume at `STORAGE_DIR` (default `./storage` inside `apps/server`) so uploaded files survive restarts. WebSockets must be enabled (they are by default on the platforms above).

Health check: `GET /health`.

## 3. Google Sign-In

In Google Cloud Console, create (or reuse) a project and configure the OAuth consent screen, then create two OAuth client IDs:

1. **Web application** client. Its ID goes into `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
2. **Android** client with package name `com.nusa.messenger` and the **SHA-1 of your signing certificate**. For EAS builds get it with `npx eas-cli credentials` (Android → keystore → SHA-1). Its ID goes into `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`. Each signing key (preview vs production, Play App Signing) needs its own Android client or SHA-1.

Set `GOOGLE_CLIENT_IDS` on the server to both IDs, comma-separated. The server verifies that the ID token's audience is one of them.

There are no client secrets in the app. If Google reports `redirect_uri_mismatch` or `invalid_request` during sign-in, re-check the package name and SHA-1 of the Android client.

## 4. Expo EAS (cloud builds)

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init
```

`eas init` writes `extra.eas.projectId` into your Expo config, which push notifications need. Add the `EXPO_PUBLIC_*` variables as EAS environment variables for the `preview` and `production` environments, then build:

```bash
npx eas-cli build --platform android --profile preview
```

The resulting `.apk` link can be opened on the phone to install.

## 5. Push notifications (FCM)

1. Create a Firebase project and add an Android app with package name `com.nusa.messenger`.
2. In Firebase project settings, generate a service-account key for FCM v1 and upload it with `npx eas-cli credentials` (Android → Google Service Account for FCM V1).
3. Download `google-services.json`, keep it out of git (it is in `.gitignore`), and provide it to EAS as a file environment variable or secret, then reference it from `app.json` under `android.googleServicesFile`.

Push needs a real device and a development/preview/production build; it does not work in Expo Go or on emulators. Until FCM is configured the app simply skips registration and everything else keeps working.
