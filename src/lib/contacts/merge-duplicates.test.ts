import { describe, expect, it } from 'vitest';
import { duplicateKey, groupPossibleDuplicates } from './merge-duplicates';

describe('duplicateKey', () => {
  it('same national number across prefix forms', () => {
    expect(duplicateKey('+91 98765 43210')).toBe('9876543210');
    expect(duplicateKey('09876543210')).toBe('9876543210');
    expect(duplicateKey('9876543210')).toBe('9876543210');
  });
  it('short numbers have no key', () => {
    expect(duplicateKey('12345')).toBeNull();
    expect(duplicateKey('')).toBeNull();
  });
});

describe('groupPossibleDuplicates', () => {
  it('groups only collisions', () => {
    const groups = groupPossibleDuplicates([
      { id: 'a', phone: '+919876543210' },
      { id: 'b', phone: '09876543210' },
      { id: 'c', phone: '+919123456780' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].contacts.map((c) => c.id)).toEqual(['a', 'b']);
  });
});
