# WACRM Master Dashboard (operator layer)

Roadmap item 1 from the 2026-12-16 all-projects audit: health + usage
master view across every brand/client account, with alerts.

## Routes
- `/master` — operator dashboard (inside the normal left-panel shell).
- `/master/[accountId]` — per-account drill-down + links to inbox /
  broadcasts / agents / settings (those act on the signed-in account;
  cross-account switcher is roadmap item 4).
- `/master-preview` — DEMO-only preview for review/screenshots.
  Renders only when `MASTER_DASHBOARD_PREVIEW=1`, else 404.

## Access gate (honest design)
No super-admin role exists yet, so access is an email allowlist:
`MASTER_ADMIN_EMAILS=a@x.com,b@y.com`. Fail-closed: unset allowlist
disables the page in production; in development it renders DEMO data
with a warning banner. Live data additionally requires
`MASTER_DASHBOARD_LIVE=1` + `SUPABASE_SERVICE_ROLE_KEY` + allowlist
pass. Roadmap item 4 replaces this with a real super-admin role, RLS
policies and an audit log.

## Data: built vs adapter-ready vs not built
**Built**
- Accounts list: brand, number, connection status, quality rating,
  daily tier + usage bar, sent/received today + 30d, failed 30d,
  broadcasts 30d, AI agent status/model, AI tokens 30d, AI errors 24h,
  handoff queue, last activity.
- Alerts (pure, unit-tested): disconnected, setup pending, quality
  RED/YELLOW, tier ≥80%/≥95%, AI errors, agent OFF on connected
  number, handoff ≥5, failure rate ≥10%.
- Usage metering foundation: per-account estimated Meta + AI cost
  (blended rates in `src/lib/master/usage.ts`) — hooks for roadmap
  item 5 billing; estimates, not invoice-grade.
- Live adapter (`src/lib/master/snapshot.ts`): read-only service-role
  aggregates over accounts / whatsapp_config / conversations /
  messages / broadcasts / ai_configs / ai_usage_log.

**Adapter-ready (needs ops step, no code change)**
- Switching demo → live: set the three env vars above on the server.
  Not yet run against production data in this preview.

**Not built yet (documented gaps)**
- Quality rating / messaging tier / display number are not persisted
  in DB; live rows show "not fetched" until a scheduled Meta health
  check job stores them (settings page fetches on demand today via
  `src/lib/whatsapp/meta-api.ts`).
- AI error counts are not persisted (usage log records successes);
  live rows report 0 = not tracked. Needs an `ai_error_log` write in
  the auto-reply path.
- Proactive alert delivery (WhatsApp/email to operator) — alerts are
  computed on page load; cron + notification is the follow-up.
- Super-admin role, account switcher, audit log (roadmap item 4).
- Billing/invoicing on top of usage metering (roadmap item 5).

## Demo data
Seeded rows in `src/lib/master/demo-data.ts` are fictional and
labelled DEMO in the UI. Nagpur Direct's real business number is
shown as the known live brand, but its metrics are demo values.
