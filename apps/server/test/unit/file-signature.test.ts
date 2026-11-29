import { describe, expect, it } from 'vitest';
import { matchesDeclaredType, sanitizeFileName } from '../../src/lib/file-signature';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const pdf = Buffer.from('%PDF-1.7\n...');
const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);

describe('matchesDeclaredType', () => {
  it('accepts content that matches the declared type', () => {
    expect(matchesDeclaredType(png, 'image/png')).toBe(true);
    expect(matchesDeclaredType(jpeg, 'image/jpeg')).toBe(true);
    expect(matchesDeclaredType(pdf, 'application/pdf')).toBe(true);
    expect(matchesDeclaredType(zip, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe(true);
    expect(matchesDeclaredType(Buffer.from('hello'), 'text/plain')).toBe(true);
  });

  it('rejects content that lies about its type', () => {
    expect(matchesDeclaredType(png, 'image/jpeg')).toBe(false);
    expect(matchesDeclaredType(Buffer.from('MZ\x90\x00 executable'), 'image/png')).toBe(false);
    expect(matchesDeclaredType(Buffer.from('<script>alert(1)</script>'), 'application/pdf')).toBe(false);
  });

  it('rejects binary data declared as plain text', () => {
    expect(matchesDeclaredType(Buffer.from([0x68, 0x00, 0x69]), 'text/plain')).toBe(false);
  });

  it('rejects unknown types', () => {
    expect(matchesDeclaredType(png, 'application/x-msdownload')).toBe(false);
  });
});

describe('sanitizeFileName', () => {
  it('strips path components', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\Users\\me\\report.pdf')).toBe('report.pdf');
  });

  it('removes control and unsafe characters', () => {
    expect(sanitizeFileName('a\u0000b"c<d>.txt')).toBe('abcd.txt');
  });

  it('falls back to a default and limits length', () => {
    expect(sanitizeFileName('   ')).toBe('file');
    expect(sanitizeFileName('x'.repeat(500)).length).toBeLessThanOrEqual(120);
  });
});
