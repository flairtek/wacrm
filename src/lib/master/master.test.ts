import { describe, expect, it } from 'vitest'
import { deriveAlerts } from './alerts'
import { checkGate, parseAllowlist } from './gate'
import { estimateUsage, usageTotals } from './usage'
import { DEMO_ACCOUNTS } from './demo-data'
import type { AccountHealth } from './types'

const base: AccountHealth = {
  accountId: 'a1', brandName: 'Test', whatsappNumber: '+91 00000 00000',
  status: 'connected', qualityRating: 'GREEN', dailyTierLimit: 1000,
  messagesSentToday: 10, messagesReceivedToday: 5, messagesSent30d: 300,
  messagesReceived30d: 200, messagesFailed30d: 2, broadcasts30d: 1,
  aiAgentEnabled: true, aiModel: 'm', aiTokens30d: 100_000, aiErrors24h: 0,
  handoffQueue: 0, lastActivityAt: null, isDemo: true,
}

describe('deriveAlerts', () => {
  it('healthy account produces no alerts', () => {
    expect(deriveAlerts([base])).toEqual([])
  })
  it('flags disconnected, quality, tier, ai errors, inactive agent', () => {
    const alerts = deriveAlerts([
      { ...base, status: 'disconnected', aiAgentEnabled: false },
      { ...base, accountId: 'a2', qualityRating: 'RED', messagesSentToday: 960 },
      { ...base, accountId: 'a3', aiErrors24h: 12, handoffQueue: 9 },
      { ...base, accountId: 'a4', status: 'setup_pending', aiAgentEnabled: false },
    ])
    const codes = alerts.map((a) => a.code)
    expect(codes).toContain('disconnected')
    expect(codes).toContain('quality_red')
    expect(codes).toContain('tier_approaching')
    expect(codes).toContain('ai_errors')
    expect(codes).toContain('handoff_waiting')
    expect(codes).toContain('setup_pending')
    expect(alerts[0].severity).toBe('critical')
  })
  it('demo seed produces a realistic alert mix', () => {
    const codes = deriveAlerts(DEMO_ACCOUNTS).map((a) => a.code)
    expect(codes).toContain('quality_yellow')
    expect(codes).toContain('disconnected')
    expect(codes).toContain('setup_pending')
  })
})

describe('gate', () => {
  it('allowlist is case-insensitive and fail-closed', () => {
    expect(parseAllowlist(' A@x.com ,b@y.com ')).toEqual(['a@x.com', 'b@y.com'])
    expect(checkGate({ email: 'a@X.com', allowlistRaw: 'a@x.com', nodeEnv: 'production' }).allowed).toBe(true)
    expect(checkGate({ email: 'evil@x.com', allowlistRaw: 'a@x.com', nodeEnv: 'production' }).allowed).toBe(false)
    expect(checkGate({ email: null, allowlistRaw: 'a@x.com', nodeEnv: 'production' }).allowed).toBe(false)
  })
  it('empty allowlist: dev demo allowed, production denied', () => {
    expect(checkGate({ email: null, allowlistRaw: undefined, nodeEnv: 'development' })).toEqual({ allowed: true, mode: 'dev-demo' })
    expect(checkGate({ email: 'a@x.com', allowlistRaw: '', nodeEnv: 'production' }).allowed).toBe(false)
  })
})

describe('usage metering', () => {
  it('estimates meta + ai cost per account and totals', () => {
    const usage = estimateUsage([base], { metaPerMessageInr: 0.2, aiPer1kTokensInr: 0.2 })
    expect(usage[0].estMetaCostInr).toBe(60)
    expect(usage[0].estAiCostInr).toBe(20)
    expect(usage[0].estTotalCostInr).toBe(80)
    expect(usageTotals(usage).estTotalCostInr).toBe(80)
  })
})
