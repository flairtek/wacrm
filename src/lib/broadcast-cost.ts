/**
 * Broadcast cost estimate (SendBroad-inspired, internal use).
 *
 * EDITABLE RATE CARD — this is the single place to update when Meta
 * changes prices. Rates are per DELIVERED template message to an
 * Indian (+91) number, in INR, before GST.
 *
 * Source note (2026-12-24): Meta's INR rate card effective
 * 2026-10-01, as reported by multiple independent sources citing that
 * card (marketing ₹0.8631; utility/authentication ₹0.115, +18% GST).
 * Meta's official pricing page (developers.facebook.com/docs/
 * whatsapp/pricing) returned 403 to our checker on 2026-12-24, so
 * these are labelled ESTIMATE rates in the UI — verify against Meta's
 * rate card / your WABA billing before relying on them, and edit
 * below when they change. Recipients outside India are charged at
 * their own country's rate, which this estimate does not model.
 */
export const WHATSAPP_RATE_CARD_INR = {
  /** Date the rates below took effect, per the source note above. */
  effectiveFrom: '2026-10-01',
  currency: 'INR',
  /** GST applied on top of Meta's rates for Indian businesses. */
  gstRate: 0.18,
  perDeliveredMessage: {
    Marketing: 0.8631,
    Utility: 0.115,
    Authentication: 0.115,
  } as Record<string, number>,
} as const;

export interface BroadcastCostEstimate {
  recipients: number;
  category: string;
  /** INR per delivered message used for the estimate. */
  perMessage: number;
  /** recipients × perMessage, before GST. Assumes all delivered. */
  subtotal: number;
  gst: number;
  total: number;
  currency: string;
  effectiveFrom: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Estimate for `recipients` template messages of `category`.
 * Unknown categories fall back to the Marketing rate (the most
 * expensive) so the estimate never understates the bill.
 */
export function estimateBroadcastCost(
  recipients: number,
  category: string | null | undefined,
): BroadcastCostEstimate {
  const rates = WHATSAPP_RATE_CARD_INR.perDeliveredMessage;
  const key = category && category in rates ? category : 'Marketing';
  const perMessage = rates[key];
  const count = Math.max(0, Math.floor(recipients) || 0);
  const subtotal = round2(count * perMessage);
  const gst = round2(subtotal * WHATSAPP_RATE_CARD_INR.gstRate);
  return {
    recipients: count,
    category: key,
    perMessage,
    subtotal,
    gst,
    total: round2(subtotal + gst),
    currency: WHATSAPP_RATE_CARD_INR.currency,
    effectiveFrom: WHATSAPP_RATE_CARD_INR.effectiveFrom,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Per-message rates are fractions of a rupee — show 4 decimals. */
export function formatRateInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(amount);
}
