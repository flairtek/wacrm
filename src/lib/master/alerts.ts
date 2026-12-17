import type { AccountHealth, MasterAlert } from './types'

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 } as const

/**
 * Derive operator alerts from account health rows. Pure function —
 * same input, same alerts — so it is unit-testable and can later run
 * in a cron for proactive notifications (roadmap item 1 follow-up).
 */
export function deriveAlerts(accounts: AccountHealth[]): MasterAlert[] {
  const alerts: MasterAlert[] = []
  const push = (
    a: AccountHealth,
    severity: MasterAlert['severity'],
    code: MasterAlert['code'],
    message: string,
  ) => alerts.push({ accountId: a.accountId, brandName: a.brandName, severity, code, message })

  for (const a of accounts) {
    if (a.status === 'disconnected') {
      push(a, 'critical', 'disconnected', 'WhatsApp number disconnected — reconnect in Settings.')
    }
    if (a.status === 'setup_pending') {
      push(a, 'info', 'setup_pending', 'Setup pending — number not connected yet.')
    }
    if (a.qualityRating === 'RED') {
      push(a, 'critical', 'quality_red', 'Meta quality rating RED — sending may be restricted.')
    } else if (a.qualityRating === 'YELLOW') {
      push(a, 'warning', 'quality_yellow', 'Meta quality rating YELLOW — review templates and opt-outs.')
    }
    if (a.dailyTierLimit && a.dailyTierLimit > 0) {
      const used = a.messagesSentToday / a.dailyTierLimit
      if (used >= 0.8) {
        push(
          a,
          used >= 0.95 ? 'critical' : 'warning',
          'tier_approaching',
          `${a.messagesSentToday}/${a.dailyTierLimit} daily tier used (${Math.round(used * 100)}%).`,
        )
      }
    }
    if (a.aiErrors24h > 0) {
      push(
        a,
        a.aiErrors24h >= 10 ? 'critical' : 'warning',
        'ai_errors',
        `${a.aiErrors24h} AI provider errors in 24h (e.g. 503/rate limit) — consider paid model.`,
      )
    }
    if (a.status === 'connected' && !a.aiAgentEnabled) {
      push(a, 'warning', 'agent_inactive', 'AI agent is OFF on a connected number.')
    }
    if (a.handoffQueue >= 5) {
      push(a, 'warning', 'handoff_waiting', `${a.handoffQueue} conversations waiting for a human.`)
    }
    if (a.messagesSent30d >= 50 && a.messagesFailed30d / a.messagesSent30d >= 0.1) {
      push(
        a,
        'warning',
        'failure_spike',
        `${a.messagesFailed30d} failed of ${a.messagesSent30d} sent in 30d (≥10%).`,
      )
    }
  }

  return alerts.sort((x, y) => SEVERITY_ORDER[x.severity] - SEVERITY_ORDER[y.severity])
}
