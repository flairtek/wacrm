/**
 * Master Dashboard (operator layer) — shared types.
 *
 * One row per WACRM account (one brand/client, one WhatsApp number).
 * Fields that come from Meta's health check (quality rating, messaging
 * tier) are nullable: null means "not fetched", never a guessed value.
 */
export type ConnectionStatus = 'connected' | 'disconnected' | 'setup_pending'
export type QualityRating = 'GREEN' | 'YELLOW' | 'RED' | null

export interface AccountHealth {
  accountId: string
  brandName: string
  /** Display number, e.g. +91 91850 70060. Null until a number connects. */
  whatsappNumber: string | null
  status: ConnectionStatus
  /** Meta quality rating from health check; null = not fetched. */
  qualityRating: QualityRating
  /** Daily messaging tier limit (e.g. 2000); null = not fetched. */
  dailyTierLimit: number | null
  messagesSentToday: number
  messagesReceivedToday: number
  messagesSent30d: number
  messagesReceived30d: number
  messagesFailed30d: number
  broadcasts30d: number
  aiAgentEnabled: boolean
  aiModel: string | null
  aiTokens30d: number
  /** AI provider errors (e.g. Gemini 503) in last 24h. */
  aiErrors24h: number
  /** Conversations waiting for a human. */
  handoffQueue: number
  /** ISO timestamp of last message/activity; null = never. */
  lastActivityAt: string | null
  /** True when this row is seeded demo data, not live. */
  isDemo: boolean
}

export type AlertSeverity = 'critical' | 'warning' | 'info'

export interface MasterAlert {
  accountId: string
  brandName: string
  severity: AlertSeverity
  code:
    | 'disconnected'
    | 'setup_pending'
    | 'quality_red'
    | 'quality_yellow'
    | 'tier_approaching'
    | 'ai_errors'
    | 'agent_inactive'
    | 'handoff_waiting'
    | 'failure_spike'
  message: string
}

export interface MasterSnapshot {
  accounts: AccountHealth[]
  alerts: MasterAlert[]
  /** 'demo' = seeded data; 'live' = Supabase service-role queries. */
  source: 'demo' | 'live'
  generatedAt: string
}
