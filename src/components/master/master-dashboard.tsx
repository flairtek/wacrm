import Link from 'next/link'
import type { AccountHealth, MasterSnapshot } from '@/lib/master/types'
import { estimateUsage, usageTotals } from '@/lib/master/usage'

const fmt = (n: number) => n.toLocaleString('en-IN')
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

function timeAgo(iso: string | null): string {
  if (!iso) return 'never'
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  if (mins < 60) return `${mins}m ago`
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`
  return `${Math.round(mins / 1440)}d ago`
}

function StatusBadge({ a }: { a: AccountHealth }) {
  const map = {
    connected: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    disconnected: 'bg-red-500/10 text-red-600 dark:text-red-400',
    setup_pending: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  } as const
  const label = { connected: 'Connected', disconnected: 'Disconnected', setup_pending: 'Setup pending' }[a.status]
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${map[a.status]}`}>{label}</span>
}

function QualityBadge({ a }: { a: AccountHealth }) {
  if (!a.qualityRating) return <span className="text-xs text-muted-foreground">not fetched</span>
  const map = {
    GREEN: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    YELLOW: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    RED: 'bg-red-500/10 text-red-600 dark:text-red-400',
  } as const
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${map[a.qualityRating]}`}>{a.qualityRating}</span>
}

export function MasterDashboard({ snapshot }: { snapshot: MasterSnapshot }) {
  const { accounts, alerts } = snapshot
  const usage = estimateUsage(accounts)
  const totals = usageTotals(usage)
  const connected = accounts.filter((a) => a.status === 'connected').length
  const sentToday = accounts.reduce((s, a) => s + a.messagesSentToday, 0)
  const handoff = accounts.reduce((s, a) => s + a.handoffQueue, 0)
  const critical = alerts.filter((a) => a.severity === 'critical').length

  const cards = [
    { label: 'Accounts', value: fmt(accounts.length), sub: `${connected} connected` },
    { label: 'Messages sent today', value: fmt(sentToday), sub: `${fmt(totals.messagesSent30d)} in 30d` },
    { label: 'Handoff queue', value: fmt(handoff), sub: 'waiting for human' },
    { label: 'Est. usage cost (30d)', value: inr(totals.estTotalCostInr), sub: 'Meta + AI estimate' },
    { label: 'Alerts', value: fmt(alerts.length), sub: `${critical} critical` },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Master Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Operator view across all brand/client WhatsApp accounts.
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${snapshot.source === 'demo' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}>
          {snapshot.source === 'demo' ? 'DEMO DATA — not live' : 'LIVE'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">{c.label}</p>
            <p className="mt-1 text-2xl font-semibold">{c.value}</p>
            <p className="text-xs text-muted-foreground">{c.sub}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border bg-card p-4">
        <h2 className="mb-3 text-base font-semibold">Alerts</h2>
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No alerts. All accounts healthy.</p>
        ) : (
          <ul className="space-y-2">
            {alerts.map((al, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${al.severity === 'critical' ? 'bg-red-500/10 text-red-600 dark:text-red-400' : al.severity === 'warning' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-sky-500/10 text-sky-600 dark:text-sky-400'}`}>
                  {al.severity}
                </span>
                <Link href={`/master/${al.accountId}`} className="font-medium hover:underline">{al.brandName}</Link>
                <span className="text-muted-foreground">{al.message}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Accounts</h2>
        {accounts.map((a) => {
          const u = usage.find((x) => x.accountId === a.accountId)
          const tierPct = a.dailyTierLimit ? Math.min(100, Math.round((a.messagesSentToday / a.dailyTierLimit) * 100)) : null
          return (
            <article key={a.accountId} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/master/${a.accountId}`} className="text-base font-semibold hover:underline">{a.brandName}</Link>
                <StatusBadge a={a} />
                <QualityBadge a={a} />
                {a.isDemo && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">DEMO</span>}
                <span className="ml-auto text-xs text-muted-foreground">last activity {timeAgo(a.lastActivityAt)}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {a.whatsappNumber ?? 'No number connected'} · AI agent {a.aiAgentEnabled ? `ON (${a.aiModel ?? 'model n/a'})` : 'OFF'}
                {a.aiErrors24h > 0 && <span className="text-red-600 dark:text-red-400"> · {a.aiErrors24h} AI errors/24h</span>}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-6">
                <div><dt className="text-xs text-muted-foreground">Sent today</dt><dd className="font-medium">{fmt(a.messagesSentToday)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Received today</dt><dd className="font-medium">{fmt(a.messagesReceivedToday)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Sent 30d</dt><dd className="font-medium">{fmt(a.messagesSent30d)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Failed 30d</dt><dd className="font-medium">{fmt(a.messagesFailed30d)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Broadcasts 30d</dt><dd className="font-medium">{fmt(a.broadcasts30d)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Handoff queue</dt><dd className="font-medium">{fmt(a.handoffQueue)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">AI tokens 30d</dt><dd className="font-medium">{fmt(a.aiTokens30d)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Est. cost 30d</dt><dd className="font-medium">{u ? inr(u.estTotalCostInr) : '—'}</dd></div>
              </dl>
              {tierPct !== null && (
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Daily tier usage</span>
                    <span>{fmt(a.messagesSentToday)}/{fmt(a.dailyTierLimit!)} ({tierPct}%)</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${tierPct >= 95 ? 'bg-red-500' : tierPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${tierPct}%` }} />
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </section>

      <p className="text-xs text-muted-foreground">
        Usage costs are estimates (blended Meta + AI rates) for the future billing dashboard — not invoice-grade.
        Quality rating/tier show “not fetched” until the scheduled Meta health check persists them.
      </p>
    </div>
  )
}
