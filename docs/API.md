# NUSA API

JSON over HTTPS. Authenticated routes need `Authorization: Bearer <accessToken>`. Errors look like `{ "error": { "code": "not_found", "message": "..." } }`.

## Auth (no token required, strictly rate limited)

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| POST | `/auth/google` | `{ idToken }` | `{ user, accessToken, refreshToken }` after server-side verification of the Google ID token |
| POST | `/auth/refresh` | `{ refreshToken }` | New token pair. The old refresh token is single-use; replaying it revokes all sessions |
| POST | `/auth/logout` | `{ refreshToken }` | 204 |
| POST | `/auth/dev` | `{ email, name }` | Development only (`ALLOW_DEV_LOGIN=true`); 404 otherwise |

## Users

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/users/me` | Own profile and settings |
| PATCH | `/users/me` | `displayName`, `username`, `notifyMessages`, `notifyPreview`, `showReadReceipts` |
| POST | `/users/me/avatar` | multipart `file` (image, max 3 MB) |
| GET | `/users/search?q=` | Name or username, min 2 chars, max 20 results |
| GET | `/users/:id/avatar` | Authenticated image |

## Conversations

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/conversations` | Chat list with last message and unread count |
| POST | `/conversations/direct` | `{ userId }` get-or-create the one-to-one chat |
| POST | `/conversations/group` | `{ title, memberIds }` |
| GET | `/conversations/:id` | Members only (404 otherwise) |
| PATCH | `/conversations/:id` | `{ title }`, group admins |
| POST | `/conversations/:id/members` | `{ userIds }`, group admins |
| DELETE | `/conversations/:id/members/:userId` | Remove a member, or leave when it is yourself |
| POST | `/conversations/:id/read` | Mark read |
| GET | `/conversations/:id/messages?cursor=&limit=` | Newest first, `{ items, nextCursor }` |
| POST | `/conversations/:id/messages` | `{ body?, clientId?, attachmentIds? }` (REST fallback) |

## Media and devices

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/media` | multipart `file`, max 10 MB, allow-listed types, returns an attachment to reference when sending |
| GET | `/media/:id` | Uploader, or members of the conversation it was sent in |
| POST | `/devices` | `{ token, platform }` Expo push token |
| DELETE | `/devices` | `{ token }` |

## Socket.IO

Connect with `auth: { token: <accessToken> }`. Unauthorized connections are rejected with `unauthorized`.

Client to server (with acknowledgement `{ ok: true, data } | { ok: false, error }`):

- `message:send` `{ conversationId, body?, clientId?, attachmentIds? }` returns the stored message. The ack is sent only after the message is committed to the database.
- `conversation:read` `{ conversationId }`
- `typing` `{ conversationId }` (no ack)

Server to client: `message:new`, `receipt:update` `{ conversationId, userId, deliveredAt?, readAt? }`, `conversation:updated`, `conversation:removed`, `typing:update`.

Message `status` is computed for the sender: `sent`, `delivered` (every other member received it) or `read` (every other member read it and allows read receipts).
