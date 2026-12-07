import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'Route not found' } });
};

/** Never leaks stack traces or internal messages to clients. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    const fieldErrors = err.flatten().fieldErrors;
    // Surface the first specific reason so the app can show something more useful than "Invalid request".
    const first = Object.values(fieldErrors).flat()[0];
    res.status(400).json({
      error: { code: 'validation_error', message: first ?? 'Invalid request', details: fieldErrors },
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({
      error: { code: tooLarge ? 'payload_too_large' : 'upload_error', message: tooLarge ? 'File is too large' : 'Invalid upload' },
    });
    return;
  }
  const status = typeof err?.status === 'number' ? err.status : undefined;
  if (status === 400 || status === 413) {
    // body-parser errors (malformed JSON, body too large)
    res.status(status).json({
      error: { code: status === 413 ? 'payload_too_large' : 'bad_request', message: status === 413 ? 'Payload too large' : 'Malformed request body' },
    });
    return;
  }
  if (process.env.VITEST) console.error('DEBUG unhandled', err);
  (req.log ?? logger).error({ err }, 'unhandled error');
  res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong' } });
};
