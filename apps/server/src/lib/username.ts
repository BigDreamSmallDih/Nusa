import { USERNAME_REGEX } from '@nusa/shared';

/** Names that look like NUSA itself or its staff. Only official accounts may take them. */
export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'nusa',
  'nusa_official',
  'nusa_support',
  'nusamessenger',
  'official',
  'verified',
  'support',
  'security',
  'moderator',
  'root',
  'system',
  'help',
  'staff',
  'team',
]);

export const isReservedUsername = (username: string): boolean => RESERVED_USERNAMES.has(username);

/** Shape check only (length, characters, starts with a letter). */
export const isWellFormedUsername = (username: string): boolean => USERNAME_REGEX.test(username);

/** Well-formed and not reserved: what an ordinary account may use. */
export function isValidUsername(username: string): boolean {
  return isWellFormedUsername(username) && !isReservedUsername(username);
}
