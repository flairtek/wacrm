import { createClient } from '@/lib/supabase/server'
import { checkGate } from '@/lib/master/gate'
import { loadMasterSnapshot } from '@/lib/master/snapshot'
import { MasterDashboard } from '@/components/master/master-dashboard'

export const dynamic = 'force-dynamic'

/**
 * Operator-only Master Dashboard. Gated by MASTER_ADMIN_EMAILS
 * allowlist (see src/lib/master/gate.ts). Fail-closed in production.
 */
export default async function MasterPage() {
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
        <h1 className="text-lg font-semibold">Master Dashboard</h1>
        <p className="mt-2 text-sm text-muted-foreground">{gate.reason}</p>
      </div>
    )
  }

  const snapshot = await loadMasterSnapshot({ gateMode: gate.mode })
  return (
    <div className="space-y-4">
      {gate.mode === 'dev-demo' && (
        <p className="rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-700 dark:text-amber-400">
          Development preview: MASTER_ADMIN_EMAILS is not set, so DEMO data is shown.
          In production this page is disabled until the allowlist is configured.
        </p>
      )}
      <MasterDashboard snapshot={snapshot} />
    </div>
  )
}
