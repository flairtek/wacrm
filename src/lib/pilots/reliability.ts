/**
 * Reliability helpers for the pilot demo chat ONLY (/api/pilots/chat).
 * Nothing here is used by the inbox/agent hot paths.
 *
 * - Transient provider failures (503/429/timeout/network) retry twice
 *   with short backoff, so a client demo does not die on a provider
 *   hiccup. The daily cap counts once per user message, not per retry.
 * - Language detection so the model is told explicitly which language
 *   to reply in, and an English-only reply to a Hinglish question can
 *   be detected and corrected once.
 */

import { AiError } from '@/lib/ai/types';

export type PilotLanguage = 'english' | 'hinglish' | 'hindi' | 'marathi';

const MARATHI_ROMAN =
  /\b(mala|pahije|ahe|kiti|udya|tumhi|tumcha|majha|majhi|nako|hoil|aahe)\b/i;
const MARATHI_DEVANAGARI = /(मला|पाहिजे|आहे|किती|उद्या|तुम्ही|माझा|माझी|नको)/;
const HINGLISH =
  /\b(mujhe|mujhko|chahiye|karna|karni|karun|hai|hain|hoon|nahi|nahin|kal|aaj|shaam|mera|meri|mere|kaise|kaunsi|kaisa|kaisi|ke liye|mein|bhi|aur|kya|kab|kahan|beti|beta|saal|tak|wala|wali|kar do|batao|bataiye|milega|hoga)\b/i;

/** Detect the visitor's language from their latest message. */
export function detectPilotLanguage(text: string): PilotLanguage {
  const t = text.trim();
  if (/[\u0900-\u097F]/.test(t)) {
    return MARATHI_DEVANAGARI.test(t) ? 'marathi' : 'hindi';
  }
  if (MARATHI_ROMAN.test(t) && !HINGLISH.test(t)) return 'marathi';
  if (HINGLISH.test(t)) return 'hinglish';
  return 'english';
}

/** Explicit reply-language instruction appended to the system prompt. */
export function languageInstruction(lang: PilotLanguage): string {
  switch (lang) {
    case 'hinglish':
      return 'LANGUAGE (strict): The visitor wrote in Hinglish (Roman Hindi mixed with English). Reply in Hinglish only — Roman script, Hindi sentence structure with common English words, e.g. "Bilkul, is weekend site visit ho sakta hai (DEMO). Aapko Saturday ya Sunday, kaunsa din suit karega?" Do NOT reply in pure English.';
    case 'hindi':
      return 'LANGUAGE (strict): The visitor wrote in Hindi (Devanagari). Reply in Hindi in Devanagari script only.';
    case 'marathi':
      return 'LANGUAGE (strict): The visitor wrote in Marathi. Reply in Marathi, matching their script (Devanagari if they used it, Roman Marathi if they used Roman).';
    case 'english':
      return 'LANGUAGE: The visitor wrote in English. Reply in English.';
  }
}

/**
 * Rough check that a reply matches the visitor's language. Used to
 * trigger one correction retry when a Hinglish question gets a
 * pure-English answer (seen in live testing).
 */
export function replyMatchesLanguage(
  lang: PilotLanguage,
  reply: string,
): boolean {
  if (lang === 'english') return true;
  if (lang === 'hindi' || lang === 'marathi') {
    // Devanagari input expects Devanagari back; Roman Marathi is fine too.
    return /[\u0900-\u097F]/.test(reply) || MARATHI_ROMAN.test(reply);
  }
  // Hinglish: reply should contain some Roman-Hindi markers.
  return HINGLISH.test(reply) || /\b(bilkul|theek|dhanyavaad|aap|aapka|aapki)\b/i.test(reply);
}

/** True for provider failures worth retrying (503/429/timeout/network). */
export function isTransientAiError(err: unknown): boolean {
  if (err instanceof AiError) {
    if (err.status === 429 || err.status >= 500) return true;
    return /timeout|rate_limited|provider_error|network|overloaded|unavailable/i.test(
      err.code,
    );
  }
  if (err instanceof Error) {
    return /timeout|timed out|network|fetch failed|ECONNRESET|ETIMEDOUT|socket/i.test(
      err.message,
    );
  }
  return false;
}

export const PILOT_RETRY_DELAYS_MS = [800, 1600] as const;

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Run `fn`, retrying transient failures up to 2 times with backoff.
 * Non-transient errors (bad key, blocked URL) throw immediately.
 * `sleep` is injectable for tests.
 */
export async function withTransientRetry<T>(
  fn: () => Promise<T>,
  sleep: (ms: number) => Promise<void> = defaultSleep,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= PILOT_RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientAiError(err) || attempt === PILOT_RETRY_DELAYS_MS.length) {
        throw err;
      }
      await sleep(PILOT_RETRY_DELAYS_MS[attempt]);
    }
  }
  throw lastErr;
}
