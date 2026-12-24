import { normalizePhone } from '@/lib/whatsapp/phone-utils';

/**
 * Possible-duplicate detection for the contact merge tool.
 *
 * Exact normalised duplicates cannot exist within an account (unique
 * index on (account_id, phone_normalized), migration 022). What still
 * fragments lists is the same person stored with different prefixes:
 * "+91 98765 43210" vs "09876543210" vs "9876543210". Those share the
 * same last-10-digit national number, so that is the grouping key.
 *
 * This is deliberately a *possible* duplicate signal: two different
 * countries can share a last-10, so the UI always shows both contacts
 * and a human confirms each merge. Nothing auto-merges.
 */
export function duplicateKey(phone: string): string | null {
  const digits = normalizePhone(phone ?? '');
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

export interface DuplicateGroup<T> {
  key: string;
  contacts: T[];
}

export function groupPossibleDuplicates<T extends { id: string; phone: string }>(
  contacts: readonly T[],
): DuplicateGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const contact of contacts) {
    const key = duplicateKey(contact.phone);
    if (!key) continue;
    const group = byKey.get(key) ?? [];
    group.push(contact);
    byKey.set(key, group);
  }
  return [...byKey.entries()]
    .filter(([, group]) => {
      if (group.length < 2) return false;
      // Same exact normalised phone is impossible per the unique index,
      // but if a stale list contains it, it is still a duplicate group.
      return true;
    })
    .map(([key, group]) => ({ key, contacts: group }))
    .sort((a, b) => b.contacts.length - a.contacts.length || a.key.localeCompare(b.key));
}
