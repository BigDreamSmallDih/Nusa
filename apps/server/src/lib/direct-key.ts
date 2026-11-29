/** Stable key identifying a one-to-one conversation between two users, regardless of order. */
export function directKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}
