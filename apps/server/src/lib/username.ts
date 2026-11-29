import { USERNAME_REGEX } from '@nusa/shared';

export const RESERVED_USERNAMES = new Set(['admin', 'administrator', 'nusa', 'support', 'root', 'system', 'help', 'staff']);

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username) && !RESERVED_USERNAMES.has(username);
}
