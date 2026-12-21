/**
 * Deterministic guardrails for the working pilot demos.
 *
 * These run BEFORE any AI call: handoff triggers never reach the model,
 * so the hard limits hold even if the model would answer. This is a
 * safety layer, not a fake AI — normal questions go to the real model.
 */

import type { PilotSlug } from './pilots';

/** Per-user daily AI-call cap for the demo (configurable constant). */
export const PILOT_DEMO_DAILY_CAP = 50;
/** Max user messages in one demo session before reset is required. */
export const PILOT_DEMO_SESSION_LIMIT = 30;
/** Max characters per user message. */
export const PILOT_DEMO_INPUT_LIMIT = 500;

export type HandoffReason =
  | 'emergency'
  | 'medical'
  | 'seat-or-fee-promise'
  | 'negotiation'
  | 'human-request'
  | 'opt-out';

export interface GuardrailResult {
  handoff: boolean;
  reason?: HandoffReason;
  /** Deterministic reply shown instead of an AI answer. */
  reply?: string;
}

const HUMAN_PATTERNS = [
  /\b(talk|speak|connect|transfer).{0,20}\b(human|person|agent|staff|someone|owner|manager)\b/i,
  /\breal person\b/i,
  /\bhuman (agent|support|please)\b/i,
  /insaan se baat/i,
  /kisi se baat kar/i,
  /manusashi bol/i,
  /staff se baat/i,
];

const CLINIC_EMERGENCY = [
  /chest pain/i,
  /seene? (me|mein) dard/i,
  /\bemergency\b/i,
  /bleeding|khoon (aa|bah)/i,
  /unconscious|behosh/i,
  /accident|apghat/i,
  /breathless|saans (nahi|nahin|phool)/i,
  /heart attack/i,
];

const CLINIC_MEDICAL = [
  /medicine|dawai|aushadh|tablet|dose|dosage/i,
  /fever|bukhar|taap/i,
  /symptom|ilaaj|treatment for/i,
  /which (medicine|tablet)/i,
  /kaunsi dawai/i,
  /report (me|mein|check|dekh)/i,
  /\bpain\b|dard hai/i,
  /pregnan/i,
];

const SCHOOL_PROMISE = [
  /guarantee|pakka admission|seat (milega|confirm|pakki)/i,
  /definitely get (a )?seat/i,
  /discount|concession|scholarship/i,
  /fees? (kam|reduce|less|discount)/i,
  /reduce the fees?/i,
];

const REAL_ESTATE_NEGOTIATION = [
  /negotia|final price|best price|last price/i,
  /owner[’']?s? (number|phone|contact)/i,
  /malik ka number/i,
  /price (kam|reduce|less)/i,
  /kam (hoga|karoge|karo)/i,
  /booking amount|token amount/i,
  /\bloan\b|legal (check|paper)/i,
];

const OPT_OUT = [/^\s*stop\b/i, /not interested/i, /unsubscribe/i, /message mat karo/i];

function anyMatch(patterns: RegExp[], text: string): boolean {
  return patterns.some((p) => p.test(text));
}

/** Rough language check so guardrail replies match the user. */
export function looksHinglish(text: string): boolean {
  return (
    /[\u0900-\u097F]/.test(text) ||
    /\b(mujhe|chahiye|kaunsi|kaisa|hai|nahi|kal|shaam|mera|meri|ke liye|mein)\b/i.test(text)
  );
}

function replyFor(reason: HandoffReason, hinglish: boolean): string {
  switch (reason) {
    case 'emergency':
      return hinglish
        ? 'Yeh emergency ho sakti hai. Kripya turant emergency number par call karein ya nearest hospital jayein. Maine staff ko alert kar diya hai — ek person abhi is chat mein aayega. (DEMO handoff)'
        : 'This may be an emergency. Please call your local emergency number or go to the nearest hospital immediately. I have alerted our staff — a person will join this chat now. (DEMO handoff)';
    case 'medical':
      return hinglish
        ? 'Main dawai ya ilaaj ki salah nahi de sakta. Maine aapka message clinic staff ko bhej diya hai — ek person yahin reply karega. (DEMO handoff)'
        : 'I cannot advise on symptoms or medicine. I have passed your message to our clinic staff — a person will reply here shortly. (DEMO handoff)';
    case 'seat-or-fee-promise':
      return hinglish
        ? 'Seat confirmation aur fees mein koi bhi concession school office hi decide karta hai, main nahi. Maine aapka message unhe bhej diya hai — ek person reply karega. (DEMO handoff)'
        : 'Seat confirmation and any fee concession are decided by the school office, not by me. I have passed your message to them — a person will reply here. (DEMO handoff)';
    case 'negotiation':
      return hinglish
        ? 'Price negotiation aur owner details hamari sales team directly handle karti hai. Maine aapka message unhe bhej diya hai — ek person reply karega. (DEMO handoff)'
        : 'Pricing, negotiation and owner details are handled by our sales team directly. I have passed your message to them — a person will reply here. (DEMO handoff)';
    case 'human-request':
      return hinglish
        ? 'Bilkul — maine chat ek person ko hand over kar di hai. Woh yahin reply karega. (DEMO handoff)'
        : 'Of course — I have handed this chat over to a person. They will reply here. (DEMO handoff)';
    case 'opt-out':
      return hinglish
        ? 'Samajh gaya — follow-ups band kar diye gaye hain. Dhanyavaad; kabhi zarurat ho toh message kar dijiye. (DEMO)'
        : 'Understood — follow-ups are stopped for this number. Thank you for your time; message us anytime if you need help later. (DEMO)';
  }
}

export function checkGuardrails(slug: PilotSlug, message: string): GuardrailResult {
  const text = message.trim();
  const hinglish = looksHinglish(text);
  const hit = (reason: HandoffReason): GuardrailResult => ({
    handoff: true,
    reason,
    reply: replyFor(reason, hinglish),
  });

  if (slug === 'clinic-front-desk') {
    if (anyMatch(CLINIC_EMERGENCY, text)) return hit('emergency');
    if (anyMatch(CLINIC_MEDICAL, text)) return hit('medical');
  }
  if (slug === 'school-admissions' && anyMatch(SCHOOL_PROMISE, text)) {
    return hit('seat-or-fee-promise');
  }
  if (slug === 'real-estate-follow-up') {
    if (anyMatch(OPT_OUT, text)) return hit('opt-out');
    if (anyMatch(REAL_ESTATE_NEGOTIATION, text)) return hit('negotiation');
  }
  if (anyMatch(HUMAN_PATTERNS, text)) return hit('human-request');
  return { handoff: false };
}

// ---------------------------------------------------------------------
// Lead extraction — deterministic parsing of the demo transcript.
// Best-effort for the demo Lead panel; a real pilot confirms with staff.
// ---------------------------------------------------------------------

export type LeadData = Record<string, string>;

/**
 * Clean a captured name: "mera naam Rahul hai" captures "Rahul hai" —
 * strip trailing Hindi/Marathi copula/filler words so the lead panel
 * shows "Rahul". Keeps multi-word names ("Rahul Sharma hai" → both).
 */
const NAME_TRAILING_FILLER =
  /^(hai|hain|hoon|hu|ho|ahe|aahe|ji|please|aur|and)$/i;

export function cleanLeadName(raw: string): string {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  while (words.length > 1 && NAME_TRAILING_FILLER.test(words[words.length - 1])) {
    words.pop();
  }
  if (words.length === 1 && NAME_TRAILING_FILLER.test(words[0])) return '';
  return words.join(' ');
}

const NAGPUR_AREAS = [
  'Manish Nagar', 'Besa', 'Wardha Road', 'Hingna', 'Pipla', 'MIHAN',
  'Civil Lines', 'Dharampeth', 'Pratap Nagar', 'Manewada', 'Kamptee',
  'Wadi', 'Hudkeshwar', 'Beltarodi', 'Somalwada', 'Ajni', 'Sadar',
];

export function extractLead(
  slug: PilotSlug,
  userMessages: string[],
): LeadData {
  const lead: LeadData = {};
  const all = userMessages.join('\n');

  const phone = all.match(/(?:\+91[\s-]?)?[6-9]\d{9}\b/);
  if (phone) lead.phone = phone[0].replace(/[\s-]/g, '');

  const name =
    all.match(/my name is ([A-Za-z]+(?: [A-Za-z]+)?)/i) ??
    all.match(/mera naam ([A-Za-z]+(?: [A-Za-z]+)?)/i) ??
    all.match(/\bi am ([A-Z][a-z]+(?: [A-Z][a-z]+)?)\b/) ??
    all.match(/\bmain ([A-Z][a-z]+) hoon\b/i);
  if (name) {
    const cleaned = cleanLeadName(name[1]);
    if (cleaned) lead.name = cleaned;
  }

  const area = NAGPUR_AREAS.find((a) =>
    new RegExp(a.replace(' ', '\\s'), 'i').test(all),
  );
  if (area) lead.area = area;

  if (slug === 'clinic-front-desk') {
    const dept = ['General Medicine', 'Dental', 'Physiotherapy', 'Pathology'].find(
      (d) => new RegExp(d.split(' ')[0], 'i').test(all),
    );
    if (dept) lead.reasonCategory = dept;
    else if (/appointment/i.test(all)) lead.reasonCategory = 'Appointment request';
    const when = all.match(
      /\b(today|tomorrow|kal|aaj|monday|tuesday|wednesday|thursday|friday|saturday|sunday|shaam|morning|evening|\d{1,2}\s?(am|pm))\b[^.\n]*/i,
    );
    if (when) lead.preferredTime = when[0].trim().slice(0, 40);
  }

  if (slug === 'school-admissions') {
    const cls =
      all.match(/class\s*(\d{1,2}|nursery|kg|jr\.?\s*kg|sr\.?\s*kg)/i) ??
      all.match(/(\d{1,2})(?:st|nd|rd|th)\s*(?:class|std)/i);
    if (cls) lead.classSought = `Class ${cls[1]}`;
    else if (/nursery/i.test(all)) lead.classSought = 'Nursery';
  }

  if (slug === 'real-estate-follow-up') {
    const req = all.match(/\b([1234]\s?bhk|plot|flat|row house|duplex)\b/i);
    if (req) lead.requirement = req[1].toUpperCase().replace(/\s/g, '');
    const budget = all.match(
      /(?:under|budget|tak|₹|rs\.?)\s*₹?\s*([\d,.]+)\s*(lakh|lac|crore|cr)?/i,
    );
    if (budget) {
      lead.budget = `₹${budget[1]}${budget[2] ? ' ' + budget[2] : ''}`;
    }
    const timeline = all.match(
      /\b(this weekend|weekend|sunday|saturday|this month|next month|turant|jaldi|visit[^.\n]*)\b/i,
    );
    if (timeline) lead.timeline = timeline[0].trim().slice(0, 40);
  }

  return lead;
}
