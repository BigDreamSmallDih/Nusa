# Architecture

```
Android app (Expo)                Server (Node 22)                    Storage
  Expo Router screens   HTTPS     Express routes ── services ──┐
  React Query cache  ──────────►  auth / users / chats /        ├──► PostgreSQL (Prisma)
  socket.io-client   ◄─ WSS ───►  messages / media / devices    └──► Storage (local disk driver)
                                  Socket.IO (sockets/) ── hub ──► Expo push service ► FCM
```

## Server modules (`apps/server/src`)

- `auth/` Google ID token verification, token issuing, refresh rotation with reuse detection.
- `users/` profile, search, avatar.
- `chats/` conversations, groups, membership and roles.
- `messages/` persistence, history, delivery, read receipts. `requireMember` is the single authorization primitive.
- `sockets/` Socket.IO server (token handshake, per-user rooms, throttling) and `hub`, which lets services push events and check presence.
- `media/` upload validation, storage interface, authenticated downloads.
- `notifications/` Expo push sender and device-token routes.
- `middleware/`, `lib/` validation, auth, rate limits, error handling, logging, DTO mapping.

## Message flow

1. The client creates a local message with a random `clientId` and shows it as "sending".
2. It emits `message:send`; if the socket is down it falls back to `POST /conversations/:id/messages`.
3. The server checks membership, validates content, writes the message in a transaction (attachments are claimed in the same transaction), then returns the ack. Retrying with the same `clientId` returns the original row.
4. After the commit the server emits `message:new` to every member's room, marks online recipients as delivered, notifies the sender with `receipt:update`, and sends push notifications to offline recipients who enabled them.
5. When a recipient opens the chat it sends `conversation:read`; read state is stored per member (`lastDeliveredAt`, `lastReadAt`) and message status is derived from it, so there is no per-message receipt table to keep in sync.

## Data model

`User`, `RefreshToken`, `Conversation` (unique `directKey` guarantees one DM per pair), `ConversationMember`, `Message` (unique `senderId + clientId` for idempotency, index on `conversationId, createdAt, id` for pagination), `Attachment`, `DeviceToken`. The initial migration also adds CHECK constraints for message length, attachment size and the direct/group key rule.

## Mobile structure (`apps/mobile`)

- `app/` routes: `(auth)` login and profile setup, `(tabs)` chats, people, settings, `chat/[id]`, `chat/new-group`, `chat/info/[id]`, `edit-profile`. An auth gate in `app/_layout.tsx` redirects by session state.
- `src/features/` auth context, chat hooks, the realtime provider that applies socket events to the React Query cache, and pure cache helpers (unit tested).
- `src/services/` API client with single-flight token refresh, socket client, uploads with progress, push registration, secure token storage.
- `src/components/`, `src/theme/` NUSA design system: navy, white, silver, one blue accent, light and dark.
