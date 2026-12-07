// Shared contract between the NUSA server and the NUSA mobile app.
// Keep this file free of runtime dependencies: it is bundled by both Metro and tsup.

export const APP_NAME = 'NUSA';
export const APP_TAGLINE = 'Connect Beyond Boundaries.';

// ---- limits -----------------------------------------------------------------

export const USERNAME_REGEX = /^[a-z][a-z0-9_]{2,23}$/;
export const DISPLAY_NAME_MAX = 60;
export const GROUP_TITLE_MAX = 80;
export const REPLY_PREVIEW_LENGTH = 140;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_ATTACHMENTS_PER_MESSAGE = 10;
export const MAX_GROUP_MEMBERS = 256;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_AVATAR_BYTES = 3 * 1024 * 1024;
export const PAGE_SIZE_DEFAULT = 30;
export const PAGE_SIZE_MAX = 100;

export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export const ALLOWED_DOCUMENT_MIME = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;
export const ALLOWED_UPLOAD_MIME: readonly string[] = [...ALLOWED_IMAGE_MIME, ...ALLOWED_DOCUMENT_MIME];

export function isImageMime(mime: string): boolean {
  return (ALLOWED_IMAGE_MIME as readonly string[]).includes(mime);
}

// ---- DTOs -------------------------------------------------------------------

export type ConversationType = 'DIRECT' | 'GROUP';
export type MemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';
/** Delivery status as seen by the sender. */
export type MessageStatus = 'sent' | 'delivered' | 'read';

export interface UserDTO {
  id: string;
  username: string | null;
  displayName: string;
  /** Relative API path; requires the Authorization header. */
  avatarUrl: string | null;
  /** True for official accounts (blue check). Only the server can set it. */
  verified: boolean;
}

export interface MeDTO extends UserDTO {
  email: string;
  needsProfile: boolean;
  settings: UserSettings;
  activity: ActivityDTO | null;
}

export interface UserSettings {
  notifyMessages: boolean;
  notifyPreview: boolean;
  showReadReceipts: boolean;
  /** When false, other people cannot find this account by name or username (one-time codes still work). */
  discoverable: boolean;
  /** When false, this account's activity is never shown to others. */
  showActivity: boolean;
}

// ---- find codes, activity and profiles ----------------------------------------

/** One-time find codes look like "N-SfGoR": a capital N, a dash and five letters or digits. */
export const FIND_CODE_REGEX = /^[Nn]-[A-Za-z0-9]{5}$/;
export const FIND_CODE_TTL_MINUTES = 60;

export const ACTIVITY_TYPES = ['PLAYING', 'LISTENING', 'WATCHING', 'WORKING', 'STUDYING', 'CUSTOM'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const ACTIVITY_TEXT_MAX = 60;
/** An activity disappears on its own this long after it was set. */
export const ACTIVITY_TTL_HOURS = 12;

export interface ActivityDTO {
  type: ActivityType;
  text: string;
  updatedAt: string;
}

export interface FindCodeDTO {
  code: string;
  expiresAt: string;
}

export interface ProfileDTO {
  user: UserDTO;
  /** Null when the person has no activity, or has hidden it. */
  activity: ActivityDTO | null;
  /** Null when presence is not shared (activity hidden). */
  online: boolean | null;
}

export interface AttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Relative API path; requires the Authorization header. */
  url: string;
  isImage: boolean;
}

/** Compact quote of the message being replied to. */
export interface ReplyPreviewDTO {
  id: string;
  senderId: string;
  /** First characters of the original text, or null when it only had attachments. */
  body: string | null;
  /** File name of the first attachment, when the original had any. */
  attachmentName: string | null;
  attachmentIsImage: boolean;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  body: string | null;
  clientId: string | null;
  createdAt: string;
  attachments: AttachmentDTO[];
  /** Null for ordinary messages, or when the original message no longer exists. */
  replyTo: ReplyPreviewDTO | null;
  status: MessageStatus;
}

export interface MemberDTO {
  user: UserDTO;
  role: MemberRole;
}

export interface ConversationDTO {
  id: string;
  type: ConversationType;
  /** Group title. Always null for DIRECT conversations (use the other member). */
  title: string | null;
  members: MemberDTO[];
  myRole: MemberRole;
  lastMessage: MessageDTO | null;
  unreadCount: number;
  createdAt: string;
  lastMessageAt: string | null;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface AuthResponse {
  user: MeDTO;
  accessToken: string;
  refreshToken: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

// ---- realtime ---------------------------------------------------------------

export const SocketEvents = {
  // client -> server
  SendMessage: 'message:send',
  MarkRead: 'conversation:read',
  Typing: 'typing',
  // server -> client
  NewMessage: 'message:new',
  ReceiptUpdate: 'receipt:update',
  ConversationUpdated: 'conversation:updated',
  ConversationRemoved: 'conversation:removed',
  TypingUpdate: 'typing:update',
  ChannelPost: 'channel:post',
  // voice calls: client -> server
  CallInvite: 'call:invite',
  CallAccept: 'call:accept',
  CallReject: 'call:reject',
  CallEnd: 'call:end',
  // voice calls: both directions (relayed WebRTC offer/answer/ICE)
  CallSignal: 'call:signal',
  // voice calls: server -> client
  CallIncoming: 'call:incoming',
  CallAccepted: 'call:accepted',
  CallEnded: 'call:ended',
} as const;

export interface SendMessagePayload {
  conversationId: string;
  body?: string | null;
  clientId?: string;
  attachmentIds?: string[];
  /** Id of a message in the same conversation that this one replies to. */
  replyToId?: string | null;
}

export type SocketAck<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface ReceiptUpdatePayload {
  conversationId: string;
  userId: string;
  deliveredAt?: string;
  readAt?: string;
}

export interface TypingPayload {
  conversationId: string;
}

export interface TypingUpdatePayload {
  conversationId: string;
  userId: string;
}

export interface ConversationEventPayload {
  conversationId: string;
}

/** Where users reach the NUSA team (shown in Settings, Privacy and Terms). */
export const SUPPORT_EMAIL = 'nusamessenger@gmail.com';

// ---- channels -----------------------------------------------------------------

export const CHANNEL_NAME_MAX = 60;
export const CHANNEL_DESCRIPTION_MAX = 300;
export const CHANNEL_POST_MAX = 2000;
export const OFFICIAL_CHANNEL_HANDLE = 'nusa';

export interface ChannelPostDTO {
  id: string;
  channelId: string;
  body: string;
  createdAt: string;
}

export interface ChannelDTO {
  id: string;
  handle: string;
  name: string;
  description: string;
  verified: boolean;
  /** The NUSA channel; the app shows the NUSA logo as its picture. */
  official: boolean;
  followerCount: number;
  following: boolean;
  /** True when the signed-in user may publish to this channel. */
  canPost: boolean;
  unreadCount: number;
  lastPost: ChannelPostDTO | null;
}

// ---- voice calls ----------------------------------------------------------------

export type CallEndReason = 'hangup' | 'rejected' | 'missed' | 'busy' | 'unavailable' | 'failed';

export interface CallIncomingPayload {
  callId: string;
  caller: UserDTO;
}

export interface CallEndedPayload {
  callId: string;
  reason: CallEndReason;
}

/** WebRTC session description or ICE candidate, relayed untouched between the two phones. */
export interface CallSignalPayload {
  callId: string;
  data: unknown;
}

export interface IceServerDTO {
  urls: string[];
  username?: string;
  credential?: string;
}

// ---- end-to-end encryption ------------------------------------------------------

/**
 * Encrypted direct-message bodies look like `e2ee1.<sender key>.<recipient key>.<nonce+ciphertext>`.
 * The server only stores them; it never has the keys to read them.
 */
export const E2EE_PREFIX = 'e2ee1.';
/** Ciphertext is larger than the text it hides (base64 plus two public keys). */
export const MAX_ENCRYPTED_MESSAGE_LENGTH = 24000;
export const isEncryptedBody = (body: string | null | undefined): boolean => !!body && body.startsWith(E2EE_PREFIX);
