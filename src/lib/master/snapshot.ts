import { deriveAlerts } from './alerts'
import { DEMO_ACCOUNTS } from './demo-data'
import type { AccountHealth, MasterSnapshot } from './types'

/**
 * Snapshot loader. DEMO by default.
 *
 * Live mode requires ALL of:
 *   MASTER_DASHBOARD_LIVE=1
 *   SUPABASE_SERVICE_ROLE_KEY set (server-only, never exposed)
 *   caller passed the allowlist gate (enforced by the page)
 *
 * Live queries are read-only aggregates via the service role (RLS
 * would scope a normal session to one account — that is exactly the
 * gap this operator layer fills; roadmap item 4 replaces this with a
 * proper super-admin role + RLS policies + audit log).
 *
 * Quality rating / messaging tier are NOT stored in the DB today —
 * the settings health check fetches them from Meta on demand
 * (src/lib/whatsapp/meta-api.ts). Live rows therefore report
 * qualityRating/dailyTierLimit as null ("not fetched") until a
 * scheduled health-check job persists them. Never guessed.
 */
export async function loadMasterSnapshot(opts: {
  gateMode: 'allowlist' | 'dev-demo'
}): Promise<MasterSnapshot> {
  const liveEnabled =
    process.env.MASTER_DASHBOARD_LIVE === '1' &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
    opts.gateMode === 'allowlist'

  if (!liveEnabled) {
    return {
      accounts: DEMO_ACCOUNTS,
      alerts: deriveAlerts(DEMO_ACCOUNTS),
      source: 'demo',
      generatedAt: new Date().toISOString(),
    }
  }

  const accounts = await loadLiveAccounts()
  return {
    accounts,
    alerts: deriveAlerts(accounts),
    source: 'live',
    generatedAt: new Date().toISOString(),
  }
}

async function loadLiveAccounts(): Promise<AccountHealth[]> {
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const now = Date.now()
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const since30d = new Date(now - 30 * 24 * 3600_000).toISOString()
  const sinceToday = todayStart.toISOString()

  const [accountsRes, configRes, convRes, msgRes, broadcastRes, aiConfigRes, aiUsageRes] =
    await Promise.all([
      db.from('accounts').select('id, name'),
      db.from('whatsapp_config').select('account_id, status, phone_number_id'),
      db.from('conversations').select('id, account_id, status, updated_at'),
      db
        .from('messages')
        .select('conversation_id, sender_type, status, created_at')
        .gte('created_at', since30d),
      db.from('broadcasts').select('account_id, created_at').gte('created_at', since30d),
      db.from('ai_configs').select('account_id, model, auto_reply_enabled, is_active'),
      db.from('ai_usage_log').select('account_id, total_tokens, created_at').gte('created_at', since30d),
    ])

  for (const res of [accountsRes, configRes, convRes, msgRes, broadcastRes, aiConfigRes, aiUsageRes]) {
    if (res.error) throw new Error(`Master dashboard live query failed: ${res.error.message}`)
  }

  const convAccount = new Map<string, string>()
  const handoff = new Map<string, number>()
  const lastActivity = new Map<string, string>()
  for (const c of convRes.data ?? []) {
    convAccount.set(c.id, c.account_id)
    if (c.status === 'pending') handoff.set(c.account_id, (handoff.get(c.account_id) ?? 0) + 1)
    const prev = lastActivity.get(c.account_id)
    if (!prev || c.updated_at > prev) lastActivity.set(c.account_id, c.updated_at)
  }

  type Counts = { sentToday: number; recvToday: number; sent30: number; recv30: number; failed30: number }
  const counts = new Map<string, Counts>()
  for (const m of msgRes.data ?? []) {
    const accountId = convAccount.get(m.conversation_id)
    if (!accountId) continue
    const c = counts.get(accountId) ?? { sentToday: 0, recvToday: 0, sent30: 0, recv30: 0, failed30: 0 }
    const today = m.created_at >= sinceToday
    if (m.sender_type === 'customer') {
      c.recv30 += 1
      if (today) c.recvToday += 1
    } else {
      c.sent30 += 1
      if (today) c.sentToday += 1
      if (m.status === 'failed') c.failed30 += 1
    }
    counts.set(accountId, c)
  }

  const broadcasts = new Map<string, number>()
  for (const b of broadcastRes.data ?? []) {
    broadcasts.set(b.account_id, (broadcasts.get(b.account_id) ?? 0) + 1)
  }
  const aiTokens = new Map<string, number>()
  for (const u of aiUsageRes.data ?? []) {
    aiTokens.set(u.account_id, (aiTokens.get(u.account_id) ?? 0) + (u.total_tokens ?? 0))
  }
  const configByAccount = new Map((configRes.data ?? []).map((c) => [c.account_id, c]))
  const aiByAccount = new Map((aiConfigRes.data ?? []).map((c) => [c.account_id, c]))

  return (accountsRes.data ?? []).map((a) => {
    const config = configByAccount.get(a.id)
    const ai = aiByAccount.get(a.id)
    const c = counts.get(a.id)
    return {
      accountId: a.id,
      brandName: a.name,
      // Display number is not stored; phone_number_id is an internal
      // Meta id, so we show null until health-check persistence lands.
      whatsappNumber: null,
      status: !config ? 'setup_pending' : config.status === 'connected' ? 'connected' : 'disconnected',
      qualityRating: null,
      dailyTierLimit: null,
      messagesSentToday: c?.sentToday ?? 0,
      messagesReceivedToday: c?.recvToday ?? 0,
      messagesSent30d: c?.sent30 ?? 0,
      messagesReceived30d: c?.recv30 ?? 0,
      messagesFailed30d: c?.failed30 ?? 0,
      broadcasts30d: broadcasts.get(a.id) ?? 0,
      aiAgentEnabled: Boolean(ai?.is_active && ai?.auto_reply_enabled),
      aiModel: ai?.model ?? null,
      aiTokens30d: aiTokens.get(a.id) ?? 0,
      // AI errors are not persisted yet (usage log records successes);
      // 0 here means "not tracked", documented in docs/master-dashboard.md.
      aiErrors24h: 0,
      handoffQueue: handoff.get(a.id) ?? 0,
      lastActivityAt: lastActivity.get(a.id) ?? null,
      isDemo: false,
    } satisfies AccountHealth
  })
}
