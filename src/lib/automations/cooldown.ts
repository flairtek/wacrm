/**
 * Per-contact automation cooldown (SendBroad-inspired, internal use).
 *
 * Stored in `automations.trigger_config.cooldown_minutes`. The engine
 * applies it to keyword-match automations: after an automation fires
 * for a contact, further keyword matches from that same contact are
 * skipped (and logged) until the cooldown expires.
 *
 * Backward compatibility: automations saved before this feature have
 * no `cooldown_minutes`, which means NO cooldown (0) — existing live
 * automations keep behaving exactly as before. The builder seeds a
 * sensible default for newly created keyword automations.
 */
export const DEFAULT_KEYWORD_COOLDOWN_MINUTES = 60;
export const MAX_COOLDOWN_MINUTES = 60 * 24 * 30; // 30 days

export function cooldownMinutesFromConfig(
  config: Record<string, unknown> | null | undefined,
): number {
  const raw = config?.cooldown_minutes;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(MAX_COOLDOWN_MINUTES, Math.round(raw));
}

/**
 * True when the last run for this contact is still inside the
 * cooldown window. `lastRunAt` is the newest non-skipped
 * automation_logs row for (automation, contact).
 */
export function isOnCooldown(
  lastRunAt: string | Date | null | undefined,
  cooldownMinutes: number,
  now: Date = new Date(),
): boolean {
  if (!lastRunAt || cooldownMinutes <= 0) return false;
  const last = new Date(lastRunAt).getTime();
  if (Number.isNaN(last)) return false;
  return now.getTime() - last < cooldownMinutes * 60 * 1000;
}
