# NUSA

**Connect Beyond Boundaries.**

NUSA is an independent Android messenger with its own backend, database and user accounts. It does not depend on Telegram, WhatsApp or any other messaging network.

- Package ID: `com.nusa.messenger`
- License: Apache-2.0

## Status

This is the first complete implementation. Every feature below is written and wired end to end, and the automated tests are written, but **nothing has been executed yet**: the environment this code was written in had no package-registry access, so `npm install`, the type checker, the tests and the Android build have not been run. The GitHub Actions workflow (`.github/workflows/ci.yml`) is set up to run all of them on the first push. Treat the first CI run as the real validation and expect to fix a few version or type issues (see [Known limitations](#known-limitations)).

## Features

| Area | What is implemented |
| --- | --- |
| Auth | Google Sign-In. The server verifies the Google ID token (signature, expiry, audience, verified email) and never trusts a client-sent email. Short-lived JWT access tokens, rotating refresh tokens stored only as hashes, reuse detection, secure logout. Tokens are kept in Android Keystore-backed SecureStore. |
| Users | Profile initialization, display name, unique username, profile picture, user search (by name or username; email is never searchable), account settings. |
| Messaging | One-to-one chats, real-time delivery over Socket.IO, persistence before acknowledgement, idempotent retries (`clientId`), history with cursor pagination, timestamps, sent / delivered / read status, typing indicators. |
| Media | Image and document attachments, upload progress, size limit (10 MB), MIME allow-list plus content sniffing, authenticated downloads limited to conversation members. |
| Groups | Create groups, add and remove members, leave, rename, owner/admin/member roles with ownership transfer, group messaging. |
| Notifications | Expo push notifications for offline recipients, per-user toggles for notifications and previews, dead-token cleanup. |
| Settings | Light / dark / system theme (navy liquid glass by default), glass-effects and haptics toggles, clear downloaded files, account, privacy (read receipts), logout. |
| Liquid glass UI | NUSA navy `#00047D` gradient backdrop, frosted panels with lit rims, floating glass tab bar, skeleton loaders. Blur can be switched off in Settings for slower phones. |
| Chat extras | Reply to a message (quoted, validated server-side to the same conversation), long-press actions (reply / copy / retry), day separators, full-screen image viewer, chat search, pin up to 5 chats (stored on the device). |

## Repository layout

```
apps/
  mobile/    Expo (React Native, TypeScript, Expo Router) Android app
  server/    Express + Socket.IO + Prisma (PostgreSQL) API
packages/
  shared/    Types and constants used by both apps
docs/        Setup, architecture and API notes
```

## Quick start (local development)

Requirements: Node.js 20+ (22 recommended), Docker (for PostgreSQL), and a development build of the app (Expo Go cannot use Google Sign-In or push notifications).

```bash
npm install

# 1. database
docker compose up -d postgres

# 2. server
cp apps/server/.env.example apps/server/.env      # then fill in JWT_ACCESS_SECRET etc.
npm run db:generate -w @nusa/server
npm run server:migrate
npm run server:dev                                 # http://localhost:4000

# 3. mobile (separate terminal)
cp apps/mobile/.env.example apps/mobile/.env
npm run mobile:start
```

Without Google credentials you can still try the app in a development build: set `ALLOW_DEV_LOGIN=true` on the server and `EXPO_PUBLIC_ENABLE_DEV_LOGIN=true` in the app. The dev login route is refused when `NODE_ENV=production`, and the app only shows the form in `__DEV__` builds.

## Environment variables

### Server (`apps/server/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | yes | 32+ character secret (`openssl rand -base64 48`) |
| `GOOGLE_CLIENT_IDS` | yes in production | Comma-separated Google OAuth client IDs accepted as the token audience (Web and Android client IDs) |
| `PORT` | no | Default `4000` |
| `ACCESS_TOKEN_TTL_SECONDS` | no | Default `900` |
| `REFRESH_TOKEN_TTL_DAYS` | no | Default `30` |
| `TRUST_PROXY` | no | Number of reverse proxies in front of the server (set `1` on most PaaS) so rate limiting sees real client IPs |
| `STORAGE_DIR` | no | Upload directory for the local storage driver (needs a persistent disk) |
| `EXPO_ACCESS_TOKEN` | no | Only if enhanced push security is enabled in your Expo account |
| `ALLOW_DEV_LOGIN` | no | Development only; the server refuses to start with it enabled in production |
| `LOG_LEVEL` | no | Default `info` |

### Mobile (`apps/mobile/.env` or EAS environment variables)

| Variable | Description |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Server base URL, HTTPS in production, no trailing slash |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Web client ID |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Google Android client ID |
| `EXPO_PUBLIC_ENABLE_DEV_LOGIN` | Development builds only |

`EXPO_PUBLIC_*` values are embedded in the app bundle, so they must never hold secrets. The mobile app contains no passwords, no Google client secret and no server secrets.

## External services you must set up

See [docs/SETUP.md](docs/SETUP.md) for step-by-step instructions:

1. A PostgreSQL database (any managed provider works).
2. A host for the server with HTTPS (Dockerfile included: `apps/server/Dockerfile`).
3. Google Cloud OAuth clients (Web and Android).
4. Expo EAS project (cloud builds, no Android Studio needed).
5. Firebase Cloud Messaging credentials uploaded to EAS (push notifications).

## Building the Android APK (from a phone, no local toolchain)

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init                      # links the project, writes the EAS project id
npx eas-cli build --platform android --profile preview   # installable .apk
```

Set the `EXPO_PUBLIC_*` variables in the EAS project (or `eas.json`) first. Use `--profile production` for a Play Store `.aab`.

## Tests and CI

```bash
npm run typecheck                                # shared, server, mobile
npm test -w @nusa/mobile                         # pure-logic unit tests
npm test -w @nusa/server                         # unit tests always run
TEST_DATABASE_URL=postgresql://... npm test -w @nusa/server   # also runs API + realtime integration tests
```

The server integration tests need a disposable PostgreSQL database; they **truncate every table**, so never point `TEST_DATABASE_URL` at real data. CI provisions one automatically and also verifies that the SQL migration matches `schema.prisma`.

What the tests cover: token signing and tampering, refresh rotation and reuse detection, Google-token rejection, authorization on every conversation route, idempotent sends, pagination, groups and roles, attachment validation and access control, push notification rules, Socket.IO authentication, persist-before-ack, delivery and read receipts, offline delivery, per-user rate limiting.

## Security notes

- HTTPS is required in production (terminate TLS at your host or proxy).
- All routes except `/auth/*` and `/health` require a valid access token; conversation and attachment access is checked against membership on every request, and non-members get `404`.
- Rate limiting: strict on `/auth`, per-user on API, messaging, uploads and search; token-bucket throttling on socket messages.
- Uploads are validated by size, MIME allow-list and file signature, stored under server-generated names and served with `nosniff` and a locked-down CSP.
- Error responses never include stack traces or internals; logs redact tokens.
- **NUSA does not provide end-to-end encryption.** Messages are encrypted in transit with TLS and stored in the server database in readable form. The app says so in Settings and on the login screen.

## Known limitations

- Dependency versions were chosen from knowledge of Expo SDK 54 and current stable releases but not installed yet. Run `npx expo install --check` in `apps/mobile` and commit the generated `package-lock.json` once CI passes, which also pins every dependency.
- Media storage is a local-disk driver behind a small `Storage` interface; plug in S3/R2 by implementing that interface (`apps/server/src/media/storage.ts`).
- Presence and socket rate limits are in memory, so the server currently runs as a single instance. Scaling out needs the Socket.IO Redis adapter and shared presence.
- A socket stays authenticated until it disconnects, even if its access token expires meanwhile.
- The chat list loads unread counts with one query per conversation; fine for an MVP, worth replacing with a single grouped query at scale.
- The app icon and splash are simple generated placeholders in the NUSA colours.

## License

Apache-2.0. See [LICENSE](LICENSE).
