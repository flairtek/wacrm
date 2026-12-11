-- ============================================================
-- 049_push_subscriptions.sql — Web Push subscriptions (PWA alerts)
--
-- One row per device/browser that opted in to push alerts for new
-- inbound WhatsApp messages. The browser's PushSubscription endpoint
-- is the natural key (unique per device+origin), so re-subscribing
-- upserts instead of duplicating.
--
-- Writes go through POST/DELETE /api/push/subscribe using the
-- service-role client after session auth (requireRole), stamping
-- account_id/user_id server-side. The send path (WhatsApp webhook)
-- also uses service-role. RLS below is the guard for any direct
-- dashboard reads: a member can only see/manage their own rows.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint     text NOT NULL UNIQUE,  -- push service URL for this device
  p256dh       text NOT NULL,         -- subscription public key (base64url)
  auth         text NOT NULL,         -- subscription auth secret (base64url)
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

-- Send path filters by account_id on every inbound message.
CREATE INDEX IF NOT EXISTS push_subscriptions_account_id_idx
  ON push_subscriptions (account_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Own rows only, and only while still a member of the account.
DROP POLICY IF EXISTS push_subscriptions_select ON push_subscriptions;
CREATE POLICY push_subscriptions_select ON push_subscriptions FOR SELECT
  USING (user_id = auth.uid() AND is_account_member(account_id));

DROP POLICY IF EXISTS push_subscriptions_insert ON push_subscriptions;
CREATE POLICY push_subscriptions_insert ON push_subscriptions FOR INSERT
  WITH CHECK (user_id = auth.uid() AND is_account_member(account_id));

DROP POLICY IF EXISTS push_subscriptions_update ON push_subscriptions;
CREATE POLICY push_subscriptions_update ON push_subscriptions FOR UPDATE
  USING (user_id = auth.uid() AND is_account_member(account_id));

DROP POLICY IF EXISTS push_subscriptions_delete ON push_subscriptions;
CREATE POLICY push_subscriptions_delete ON push_subscriptions FOR DELETE
  USING (user_id = auth.uid() AND is_account_member(account_id));
