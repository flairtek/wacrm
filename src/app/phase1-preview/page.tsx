import { notFound } from 'next/navigation'
import { estimateBroadcastCost, formatInr, formatRateInr } from '@/lib/broadcast-cost'
import { IndianRupee, Layers, Merge } from 'lucide-react'

export const dynamic = 'force-dynamic'

/**
 * DEMO preview of the SendBroad Phase 1 UI for review/screenshots.
 * Renders only when PHASE1_PREVIEW=1; otherwise 404. All data below
 * is labelled demo data — the real screens are Contacts → Segments /
 * Merge duplicates, the broadcast wizard, and the automation builder,
 * which need migration 050 applied and a signed-in account. The cost
 * figures use the real estimateBroadcastCost() calculation.
 */
export default function Phase1PreviewPage() {
  if (process.env.PHASE1_PREVIEW !== '1') notFound()
  const cost = estimateBroadcastCost(250, 'Marketing')

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl space-y-6 bg-background p-4 sm:p-6">
      <header>
        <p className="text-xs font-semibold tracking-wide text-primary">
          DEMO PREVIEW — sample data, not live
        </p>
        <h1 className="mt-1 text-2xl font-bold text-foreground">
          WACRM Phase 1: segments, cost estimate, cooldown, merge
        </h1>
      </header>

      {/* 1. Saved segments */}
      <section className="space-y-3 rounded-xl border border-border bg-card/50 p-4">
        <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Layers className="h-4 w-4 text-primary" /> Saved segments (Contacts)
        </h2>
        {[
          ['Nagpur builders', 'builder · active in last 30 days'],
          ['Car dealers', 'dealer'],
          ['BD hospitals', 'bangladesh · hospital'],
          ['Nagpur hospitals', 'nagpur · hospital'],
        ].map(([name, desc]) => (
          <div
            key={name}
            className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2"
          >
            <div>
              <p className="text-sm font-medium text-foreground">{name}</p>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
            <Layers className="h-4 w-4 text-muted-foreground" />
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          In the broadcast wizard, “Saved Segment” appears as an audience
          option beside tags / custom field / CSV.
        </p>
      </section>

      {/* 2. Cost estimate */}
      <section className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-4 w-4 text-primary" />
          <p className="text-sm font-medium text-foreground">
            Estimated cost (broadcast review step)
          </p>
        </div>
        <p className="text-2xl font-semibold text-foreground">
          {formatInr(cost.total)}
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            incl. GST, if all delivered
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {cost.recipients} recipients × {cost.category}{' '}
          {formatRateInr(cost.perMessage)} = {formatInr(cost.subtotal)} + GST{' '}
          {formatInr(cost.gst)}
        </p>
        <p className="text-xs text-muted-foreground">
          Estimate at Meta India rates effective {cost.effectiveFrom}, before
          delivery failures. Verify in your Meta billing.
        </p>
      </section>

      {/* 3. Cooldown */}
      <section className="space-y-2 rounded-xl border border-border bg-card/50 p-4">
        <h2 className="text-sm font-medium text-foreground">
          Keyword automation cooldown (automation builder)
        </h2>
        <label className="block text-xs font-medium text-muted-foreground">
          Cooldown per contact (minutes)
        </label>
        <div className="h-9 w-full max-w-xs rounded-md border border-border bg-muted px-2.5 py-1.5 text-sm text-foreground">
          60
        </div>
        <p className="text-xs text-muted-foreground">
          Repeat keyword matches from the same contact are skipped and logged
          as “skipped (cooldown)”. Blank = no cooldown, so existing
          automations are unchanged.
        </p>
      </section>

      {/* 4. Merge duplicates */}
      <section className="space-y-3 rounded-xl border border-border bg-card/50 p-4">
        <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Merge className="h-4 w-4 text-primary" /> Merge duplicate contacts
          (Contacts)
        </h2>
        <p className="text-xs font-medium text-muted-foreground">
          Same number ending 9876543210
        </p>
        {[
          ['Demo Builder (keep this one)', '+91 98765 43210', '1 conversation · 2 notes · 1 deal · 3 tags', true],
          ['Demo Builder', '09876543210', '1 conversation · 0 notes · 0 deals · 1 tag', false],
        ].map(([name, phone, counts, keep]) => (
          <div
            key={phone as string}
            className={`rounded-lg border p-3 ${
              keep
                ? 'border-primary/40 bg-primary/5'
                : 'border-border bg-muted/40'
            }`}
          >
            <p className="text-sm font-medium text-foreground">{name}</p>
            <p className="text-xs text-muted-foreground">{phone}</p>
            <p className="mt-1 text-xs text-muted-foreground">{counts}</p>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          History moves to the kept contact, an audit record is saved, and
          nothing merges without your confirm.
        </p>
      </section>
    </main>
  )
}
