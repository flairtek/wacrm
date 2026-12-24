import { describe, expect, it } from 'vitest';
import { cooldownMinutesFromConfig, isOnCooldown } from './cooldown';

describe('cooldownMinutesFromConfig', () => {
  it('absent/invalid means no cooldown (existing automations unchanged)', () => {
    expect(cooldownMinutesFromConfig({})).toBe(0);
    expect(cooldownMinutesFromConfig(null)).toBe(0);
    expect(cooldownMinutesFromConfig({ cooldown_minutes: '60' })).toBe(0);
    expect(cooldownMinutesFromConfig({ cooldown_minutes: -5 })).toBe(0);
  });
  it('rounds and clamps', () => {
    expect(cooldownMinutesFromConfig({ cooldown_minutes: 59.6 })).toBe(60);
    expect(cooldownMinutesFromConfig({ cooldown_minutes: 999999 })).toBe(43200);
  });
});

describe('isOnCooldown', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  it('inside window blocks, outside allows', () => {
    expect(isOnCooldown('2026-12-24T11:30:00Z', 60, now)).toBe(true);
    expect(isOnCooldown('2026-12-24T10:59:00Z', 60, now)).toBe(false);
  });
  it('no last run or zero cooldown never blocks', () => {
    expect(isOnCooldown(null, 60, now)).toBe(false);
    expect(isOnCooldown('2026-12-24T11:59:00Z', 0, now)).toBe(false);
  });
});
