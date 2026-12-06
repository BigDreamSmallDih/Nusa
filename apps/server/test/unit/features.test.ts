import { describe, expect, it } from 'vitest';
import { ACTIVITY_TTL_HOURS } from '@nusa/shared';
import { toActivityDTO } from '../../src/lib/dto';
import { generateFindCode, normalizeFindCode } from '../../src/lib/find-code';

describe('find codes', () => {
  it('generates N- codes that validate and rarely repeat', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const code = generateFindCode();
      expect(code).toMatch(/^N-[A-Za-z2-9]{5}$/);
      expect(normalizeFindCode(code)).toBe(code);
      seen.add(code);
    }
    expect(seen.size).toBeGreaterThan(195);
  });

  it('normalizes a lowercase prefix and rejects bad input', () => {
    expect(normalizeFindCode(' n-SfGoR ')).toBe('N-SfGoR');
    for (const bad of ['', 'SfGoR', 'N-SfGo', 'N-SfGoRx', 'X-SfGoR', 'N-Sf GoR']) expect(normalizeFindCode(bad)).toBeNull();
  });
});

describe('toActivityDTO', () => {
  const base = { activityType: 'PLAYING', activityText: 'chess', activityAt: new Date('2026-12-06T10:00:00Z') };

  it('returns the activity while it is fresh', () => {
    const now = base.activityAt.getTime() + 60_000;
    expect(toActivityDTO(base, now)).toMatchObject({ type: 'PLAYING', text: 'chess' });
  });

  it('expires after the TTL and ignores empty or unknown values', () => {
    const late = base.activityAt.getTime() + (ACTIVITY_TTL_HOURS * 60 * 60 * 1000 + 1);
    expect(toActivityDTO(base, late)).toBeNull();
    expect(toActivityDTO({ ...base, activityType: null }, base.activityAt.getTime())).toBeNull();
    expect(toActivityDTO({ ...base, activityType: 'FLYING' }, base.activityAt.getTime())).toBeNull();
  });
});
