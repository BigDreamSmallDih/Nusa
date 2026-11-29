import { randomUUID } from 'node:crypto';
import type { Attachment } from '@prisma/client';
import { ALLOWED_UPLOAD_MIME, isImageMime } from '@nusa/shared';
import { forbidden, notFound, payloadTooLarge, unsupportedMedia } from '../lib/errors';
import { matchesDeclaredType, sanitizeFileName } from '../lib/file-signature';
import { prisma } from '../lib/prisma';
import type { Storage } from './storage';

export interface IncomingFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface UploadRules {
  maxBytes: number;
  imagesOnly: boolean;
}

/** multer decodes multipart filenames as latin1; recover the UTF-8 name the client sent. */
function decodeFileName(name: string): string {
  try {
    return Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    return name;
  }
}

export async function storeUpload(
  storage: Storage,
  userId: string,
  file: IncomingFile,
  rules: UploadRules,
): Promise<Attachment> {
  const mime = file.mimetype.toLowerCase();
  if (!ALLOWED_UPLOAD_MIME.includes(mime) || (rules.imagesOnly && !isImageMime(mime))) {
    throw unsupportedMedia();
  }
  if (file.size <= 0) throw unsupportedMedia('Empty file');
  if (file.size > rules.maxBytes) throw payloadTooLarge(`File exceeds ${Math.round(rules.maxBytes / 1024 / 1024)} MB`);
  if (!matchesDeclaredType(file.buffer, mime)) throw unsupportedMedia('File content does not match its type');

  const storageKey = randomUUID();
  await storage.put(storageKey, file.buffer);
  try {
    return await prisma.attachment.create({
      data: {
        uploaderId: userId,
        storageKey,
        fileName: sanitizeFileName(decodeFileName(file.originalname)),
        mimeType: mime,
        sizeBytes: file.size,
      },
    });
  } catch (err) {
    await storage.remove(storageKey).catch(() => undefined);
    throw err;
  }
}

/**
 * An attachment is visible to its uploader, and (once attached to a message) to the members of
 * that message's conversation. Everyone else gets a 404 so the id leaks nothing.
 */
export async function getAccessibleAttachment(userId: string, attachmentId: string): Promise<Attachment> {
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: { message: { select: { conversationId: true } } },
  });
  if (!attachment) throw notFound();

  if (attachment.messageId === null) {
    if (attachment.uploaderId !== userId) throw notFound();
  } else {
    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: attachment.message!.conversationId, userId } },
      select: { id: true },
    });
    if (!member) throw notFound();
  }
  const { message: _message, ...plain } = attachment;
  return plain;
}

export function assertOwner(userId: string, attachment: Attachment) {
  if (attachment.uploaderId !== userId) throw forbidden();
}
