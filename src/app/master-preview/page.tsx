import { notFound } from 'next/navigation'
import { loadMasterSnapshot } from '@/lib/master/snapshot'
import { MasterDashboard } from '@/components/master/master-dashboard'

export const dynamic = 'force-dynamic'

/**
 * DEMO preview of the Master Dashboard for review/screenshots.
 * Renders only when MASTER_DASHBOARD_PREVIEW=1 is set in the
 * environment; otherwise 404. Always demo data (gateMode dev-demo
 * can never enable live queries — see snapshot.ts).
 */
export default async function MasterPreviewPage() {
  if (process.env.MASTER_DASHBOARD_PREVIEW !== '1') notFound()
  const snapshot = await loadMasterSnapshot({ gateMode: 'dev-demo' })
  return (
    <main className="min-h-screen bg-background p-4 sm:p-6">
      <MasterDashboard snapshot={snapshot} />
    </main>
  )
}
