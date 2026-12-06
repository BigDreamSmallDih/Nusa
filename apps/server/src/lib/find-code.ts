import { randomInt } from 'node:crypto';
import { FIND_CODE_REGEX } from '@nusa/shared';

// No 0/O or 1/I/l, so a code read aloud or typed from a screenshot is hard to get wrong.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** A fresh one-time code such as "N-SfGoR". The prefix is always a capital N. */
export function generateFindCode(): string {
  let tail = '';
  for (let i = 0; i < 5; i += 1) tail += ALPHABET[randomInt(ALPHABET.length)];
  return `N-${tail}`;
}

/** Trims, validates and normalizes the prefix to "N-". Returns null for anything else. */
export function normalizeFindCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!FIND_CODE_REGEX.test(trimmed)) return null;
  return `N-${trimmed.slice(2)}`;
}
