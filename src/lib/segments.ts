import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchAllInChunks, fetchAllPages } from '@/lib/supabase/paged-query';

/**
 * Saved contact segments (SendBroad-inspired, internal use).
 *
 * A segment is a named, reusable audience filter owned by one account:
 * tags (ANY), pipeline stages (contact has a deal in ANY of them) and
 * last-activity window (based on the contact's conversation
 * `last_message_at`). Filters combine with AND across groups; an empty
 * group matches everything. Segment names are user-created — no brand
 * data is hardcoded here.
 */

export type SegmentActivityMode = 'active_within' | 'inactive_for';

export interface SegmentFilters {
  tagIds: string[];
  stageIds: string[];
  activityMode: SegmentActivityMode | null;
  /** Days for the activity window; null when activityMode is null. */
  activityDays: number | null;
}

export interface ContactSegment {
  id: string;
  account_id: string;
  user_id: string;
  name: string;
  filters: SegmentFilters;
  created_at: string;
  updated_at: string;
}

export const EMPTY_SEGMENT_FILTERS: SegmentFilters = {
  tagIds: [],
  stageIds: [],
  activityMode: null,
  activityDays: null,
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === 'string' && UUID_RE.test(v)))];
}

/** Normalise untrusted filter JSON (API body / DB row) into a safe shape. */
export function normalizeSegmentFilters(value: unknown): SegmentFilters {
  const raw = (value ?? {}) as Record<string, unknown>;
  const mode =
    raw.activityMode === 'active_within' || raw.activityMode === 'inactive_for'
      ? raw.activityMode
      : null;
  const days =
    typeof raw.activityDays === 'number' && Number.isFinite(raw.activityDays)
      ? Math.min(3650, Math.max(1, Math.round(raw.activityDays)))
      : null;
  return {
    tagIds: cleanIds(raw.tagIds),
    stageIds: cleanIds(raw.stageIds),
    activityMode: mode && days ? mode : null,
    activityDays: mode && days ? days : null,
  };
}

export function hasAnySegmentFilter(filters: SegmentFilters): boolean {
  return (
    filters.tagIds.length > 0 ||
    filters.stageIds.length > 0 ||
    filters.activityMode !== null
  );
}

export interface SegmentCandidate {
  tagIds: readonly string[];
  stageIds: readonly string[];
  /** ISO timestamp of last conversation activity, or null if none. */
  lastActivityAt: string | null;
}

/** Pure matcher — the same semantics the DB resolver below implements. */
export function matchesSegment(
  candidate: SegmentCandidate,
  filters: SegmentFilters,
  now: Date = new Date(),
): boolean {
  if (filters.tagIds.length > 0) {
    if (!filters.tagIds.some((id) => candidate.tagIds.includes(id))) return false;
  }
  if (filters.stageIds.length > 0) {
    if (!filters.stageIds.some((id) => candidate.stageIds.includes(id))) return false;
  }
  if (filters.activityMode && filters.activityDays) {
    const cutoff = now.getTime() - filters.activityDays * 24 * 60 * 60 * 1000;
    const last = candidate.lastActivityAt
      ? new Date(candidate.lastActivityAt).getTime()
      : null;
    if (filters.activityMode === 'active_within') {
      if (last === null || last < cutoff) return false;
    } else if (last !== null && last >= cutoff) {
      return false;
    }
  }
  return true;
}

async function idsForTags(db: SupabaseClient, tagIds: string[]): Promise<Set<string>> {
  const rows = await fetchAllInChunks<{ contact_id: string }, string>(
    tagIds,
    (slice, from, to) =>
      db.from('contact_tags').select('contact_id').in('tag_id', slice).order('id').range(from, to),
  );
  return new Set(rows.map((r) => r.contact_id));
}

async function idsForStages(db: SupabaseClient, stageIds: string[]): Promise<Set<string>> {
  const rows = await fetchAllInChunks<{ contact_id: string }, string>(
    stageIds,
    (slice, from, to) =>
      db.from('deals').select('contact_id').in('stage_id', slice).order('id').range(from, to),
  );
  return new Set(rows.map((r) => r.contact_id));
}

async function idsForActivity(
  db: SupabaseClient,
  mode: SegmentActivityMode,
  days: number,
  now: Date,
): Promise<Set<string>> {
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  if (mode === 'active_within') {
    const rows = await fetchAllPages<{ contact_id: string }>((from, to) =>
      db
        .from('conversations')
        .select('contact_id')
        .gte('last_message_at', cutoff)
        .order('id')
        .range(from, to),
    );
    return new Set(rows.map((r) => r.contact_id));
  }
  // inactive_for: every contact EXCEPT those active since the cutoff.
  // Contacts with no conversation at all count as inactive.
  const [contacts, active] = await Promise.all([
    fetchAllPages<{ id: string }>((from, to) =>
      db.from('contacts').select('id').order('id').range(from, to),
    ),
    idsForActivity(db, 'active_within', days, now),
  ]);
  return new Set(contacts.map((c) => c.id).filter((id) => !active.has(id)));
}

/**
 * Resolve a segment to contact ids. RLS on the underlying tables scopes
 * every query to the caller's account. Returns null when the segment
 * has no filters (caller decides whether that means "all contacts").
 */
export async function resolveSegmentContactIds(
  db: SupabaseClient,
  filters: SegmentFilters,
  now: Date = new Date(),
): Promise<Set<string> | null> {
  const groups: Set<string>[] = [];
  if (filters.tagIds.length > 0) groups.push(await idsForTags(db, filters.tagIds));
  if (filters.stageIds.length > 0) groups.push(await idsForStages(db, filters.stageIds));
  if (filters.activityMode && filters.activityDays) {
    groups.push(await idsForActivity(db, filters.activityMode, filters.activityDays, now));
  }
  if (groups.length === 0) return null;
  const [first, ...rest] = groups.sort((a, b) => a.size - b.size);
  return new Set([...first].filter((id) => rest.every((g) => g.has(id))));
}
