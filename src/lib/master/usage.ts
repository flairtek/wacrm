import type { AccountHealth } from './types'

/**
 * Usage metering foundation (roadmap item 5 hooks).
 *
 * Estimates only — Meta bills per delivered template message by
 * category/country and AI providers bill per token, so these rates
 * are configurable placeholders for the future billing dashboard,
 * NOT invoice-grade numbers. Defaults: India utility ₹0.115/msg,
 * marketing ₹0.8631/msg (Meta India rates checked 2026-12-16),
 * blended here at a utility-heavy mix; AI at a rough blended
 * ₹0.20 per 1k tokens. Override via env in the billing phase.
 */
export interface UsageRates {
  /** Blended Meta cost per sent message, INR. */
  metaPerMessageInr: number
  /** Blended AI cost per 1,000 tokens, INR. */
  aiPer1kTokensInr: number
}

export const DEFAULT_RATES: UsageRates = {
  metaPerMessageInr: 0.2,
  aiPer1kTokensInr: 0.2,
}

export interface AccountUsage {
  accountId: string
  brandName: string
  messagesSent30d: number
  aiTokens30d: number
  estMetaCostInr: number
  estAiCostInr: number
  estTotalCostInr: number
}

export function estimateUsage(
  accounts: AccountHealth[],
  rates: UsageRates = DEFAULT_RATES,
): AccountUsage[] {
  return accounts.map((a) => {
    const estMetaCostInr = round2(a.messagesSent30d * rates.metaPerMessageInr)
    const estAiCostInr = round2((a.aiTokens30d / 1000) * rates.aiPer1kTokensInr)
    return {
      accountId: a.accountId,
      brandName: a.brandName,
      messagesSent30d: a.messagesSent30d,
      aiTokens30d: a.aiTokens30d,
      estMetaCostInr,
      estAiCostInr,
      estTotalCostInr: round2(estMetaCostInr + estAiCostInr),
    }
  })
}

export function usageTotals(usage: AccountUsage[]) {
  return {
    messagesSent30d: usage.reduce((s, u) => s + u.messagesSent30d, 0),
    aiTokens30d: usage.reduce((s, u) => s + u.aiTokens30d, 0),
    estTotalCostInr: round2(usage.reduce((s, u) => s + u.estTotalCostInr, 0)),
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
