import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { checkGate } from '@/lib/master/gate'
import { loadMasterSnapshot } from '@/lib/master/snapshot'
import { estimateUsage } from '@/lib/master/usage'

export const dynamic = 'force-dynamic'

const fmt = (n: number) => n.toLocaleString('en-IN')

export default async function MasterAccountPage({
  params,
}: {
  params: Promise<{ accountId: string }>
}) {
  const { accountId } = await params
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const gate = checkGate({
    email: data.user?.email,
    allowlistRaw: process.env.MASTER_ADMIN_EMAILS,
    nodeEnv: process.env.NODE_ENV,
  })
  if (!gate.allowed) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border bg-card p-6 text-center">
        <p className="text-sm text-muted-foreground">{gate.reason}</p>
      </div>
    )
  }

  const snapshot = await loadMasterSnapshot({ gateMode: gate.mode })
  const a = snapshot.accounts.find((x) => x.accountId === accountId)
  if (!a) notFound()
  const usage = estimateUsage([a])[0]
  const alerts = snapshot.alerts.filter((al) => al.accountId === accountId)

  const rows: [string, string][] = [
    ['WhatsApp number', a.whatsappNumber ?? 'Not connected'],
    ['Status', a.status.replace('_', ' ')],
    ['Meta quality rating', a.qualityRating ?? 'not fetched'],
    ['Daily tier limit', a.dailyTierLimit ? fmt(a.dailyTierLimit) : 'not fetched'],
    ['Sent today / received today', `${fmt(a.messagesSentToday)} / ${fmt(a.messagesReceivedToday)}`],
    ['Sent 30d / received 30d', `${fmt(a.messagesSent30d)} / ${fmt(a.messagesReceived30d)}`],
    ['Failed 30d', fmt(a.messagesFailed30d)],
    ['Broadcasts 30d', fmt(a.broadcasts30d)],
    ['AI agent', a.aiAgentEnabled ? `ON (${a.aiModel ?? 'model n/a'})` : 'OFF'],
    ['AI tokens 30d', fmt(a.aiTokens30d)],
    ['AI errors 24h', fmt(a.aiErrors24h)],
    ['Handoff queue', fmt(a.handoffQueue)],
    ['Est. Meta cost 30d', `₹${usage.estMetaCostInr}`],
    ['Est. AI cost 30d', `₹${usage.estAiCostInr}`],
    ['Est. total cost 30d', `₹${usage.estTotalCostInr}`],
    ['Data source', a.isDemo ? 'DEMO (seeded)' : 'Live'],
  ]

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <Link href="/master" className="text-sm text-muted-foreground hover:underline">← Master Dashboard</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{a.brandName}</h1>
      {alerts.length > 0 && (
        <ul className="space-y-1 rounded-xl border bg-card p-4 text-sm">
          {alerts.map((al, i) => (
            <li key={i}><span className="font-semibold uppercase">{al.severity}</span> — {al.message}</li>
          ))}
        </ul>
      )}
      <dl className="divide-y rounded-xl border bg-card">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Account views (inbox, broadcasts, agents, settings) operate on your signed-in account.
        Cross-account switcher arrives with the super-admin role (roadmap item 4); until then,
        sign in with that brand&apos;s login to act inside it.
      </p>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/inbox" className="rounded-lg border px-3 py-2 hover:bg-muted">Inbox</Link>
        <Link href="/broadcasts" className="rounded-lg border px-3 py-2 hover:bg-muted">Broadcasts</Link>
        <Link href="/agents" className="rounded-lg border px-3 py-2 hover:bg-muted">AI Agents</Link>
        <Link href="/settings" className="rounded-lg border px-3 py-2 hover:bg-muted">Settings</Link>
      </div>
    </div>
  )
}
