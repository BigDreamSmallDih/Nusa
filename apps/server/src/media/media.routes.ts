import { Router, type Response } from 'express';
import multer from 'multer';
import type { Attachment } from '@prisma/client';
import { MAX_UPLOAD_BYTES, isImageMime } from '@nusa/shared';
import { toAttachmentDTO } from '../lib/dto';
import { badRequest } from '../lib/errors';
import { uid } from '../middleware/auth';
import { messagingLimiter } from '../middleware/rate-limit';
import { getAccessibleAttachment, storeUpload } from './media.service';
import type { Storage } from './storage';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 },
});

export function sendAttachment(res: Response, storage: Storage, attachment: Attachment) {
  const inline = isImageMime(attachment.mimeType);
  res.setHeader('Content-Type', attachment.mimeType);
  res.setHeader('Content-Length', String(attachment.sizeBytes));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
  );
  const stream = storage.stream(attachment.storageKey);
  stream.on('error', () => {
    if (!res.headersSent) res.status(404).json({ error: { code: 'not_found', message: 'File not found' } });
    else res.destroy();
  });
  stream.pipe(res);
}

export function mediaRouter(storage: Storage): Router {
  const router = Router();

  // Upload a file that can later be referenced by id when sending a message.
  router.post('/', messagingLimiter, upload.single('file'), async (req, res) => {
    if (!req.file) throw badRequest('Missing "file" field');
    const attachment = await storeUpload(storage, uid(req), req.file, { maxBytes: MAX_UPLOAD_BYTES, imagesOnly: false });
    res.status(201).json(toAttachmentDTO(attachment));
  });

  // Authenticated download. Access follows conversation membership.
  router.get('/:id', async (req, res) => {
    const attachment = await getAccessibleAttachment(uid(req), String(req.params.id));
    sendAttachment(res, storage, attachment);
  });

  return router;
}
