import os from 'node:os';
import path from 'node:path';

// Must run before any application module reads process.env (src/config.ts validates on import).
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_ACCESS_SECRET ??= 'test-only-secret-test-only-secret-0123456789';
process.env.ALLOW_DEV_LOGIN = 'false';
process.env.OFFICIAL_EMAILS = 'boss@example.test, Other@Example.test';
process.env.STORAGE_DIR = path.join(os.tmpdir(), `nusa-test-storage-${process.pid}`);
// Integration tests only run when TEST_DATABASE_URL points at a disposable PostgreSQL database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://invalid:invalid@localhost:5432/invalid';
