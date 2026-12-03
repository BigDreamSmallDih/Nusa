import { z } from 'zod';
import { MAX_ATTACHMENTS_PER_MESSAGE, MAX_MESSAGE_LENGTH, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from '@nusa/shared';

export const sendBodySchema = z.object({
  body: z.string().max(MAX_MESSAGE_LENGTH).nullish(),
  clientId: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  attachmentIds: z.array(z.string().min(1).max(64)).max(MAX_ATTACHMENTS_PER_MESSAGE).optional(),
  replyToId: z.string().min(1).max(64).nullish(),
});

export const socketSendSchema = sendBodySchema.extend({
  conversationId: z.string().min(1).max(64),
});

export const conversationIdSchema = z.object({ conversationId: z.string().min(1).max(64) });

export const listQuerySchema = z.object({
  cursor: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
});
