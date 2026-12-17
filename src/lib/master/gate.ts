/**
 * Master Dashboard access gate.
 *
 * There is no super-admin role in WACRM yet (roadmap item 4), so the
 * operator view is gated by an explicit email allowlist:
 *
 *   MASTER_ADMIN_EMAILS=mirza@example.com,ops@example.com
 *
 * Rules (fail-closed):
 * - Allowlist set  -> only listed emails (case-insensitive) may view.
 * - Allowlist empty -> nobody in production; in development the page
 *   renders DEMO data with a visible warning banner so the preview
 *   can be reviewed locally. It never exposes live data ungated:
 *   live mode additionally requires MASTER_DASHBOARD_LIVE=1 AND a
 *   service-role key AND a passing allowlist check (see snapshot.ts).
 */
export function parseAllowlist(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}

export type GateResult =
  | { allowed: true; mode: 'allowlist' | 'dev-demo' }
  | { allowed: false; reason: string }

export function checkGate(args: {
  email: string | null | undefined
  allowlistRaw: string | undefined
  nodeEnv: string | undefined
}): GateResult {
  const allowlist = parseAllowlist(args.allowlistRaw)
  if (allowlist.length > 0) {
    const email = args.email?.trim().toLowerCase()
    if (email && allowlist.includes(email)) return { allowed: true, mode: 'allowlist' }
    return { allowed: false, reason: 'Your email is not on the Master Dashboard allowlist.' }
  }
  if (args.nodeEnv !== 'production') return { allowed: true, mode: 'dev-demo' }
  return {
    allowed: false,
    reason: 'MASTER_ADMIN_EMAILS is not configured — Master Dashboard is disabled.',
  }
}
