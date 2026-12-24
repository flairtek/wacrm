-- ============================================================
-- 050_sendbroad_phase1_internal.sql
--
-- SendBroad-inspired Phase 1 features for Mirza's own projects
-- (not for sale): saved contact segments, contact merge tool,
-- automation cooldown logging.
--
--   1. contact_segments — named reusable audience filters
--      (tags / pipeline stages / last activity), account-scoped.
--   2. contact_merge_audit + merge_contacts(survivor, loser) RPC —
--      human-confirmed merge of two contacts in the same account.
--      Re-points every child record (same lists as migrations 022
--      and 036) before deleting the loser; nothing is dropped
--      silently. Audit row keeps the loser's identity snapshot.
--   3. automation_logs.status gains 'skipped_cooldown' so a
--      keyword automation skipped by its per-contact cooldown is
--      visible in the logs instead of looking like a failure.
--
-- Idempotent — safe to run multiple times.
-- APPLY BEFORE deploying the matching app code: the segments UI,
-- merge tool and cooldown log insert depend on these objects.
-- ============================================================

-- ------------------------------------------------------------
-- 1) CONTACT_SEGMENTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contact_segments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  -- Author / audit only — never used for tenancy isolation.
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  -- { tagIds: uuid[], stageIds: uuid[],
  --   activityMode: 'active_within'|'inactive_for'|null,
  --   activityDays: int|null } — validated app-side
  -- (src/lib/segments.ts normalizeSegmentFilters).
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_segments_account
  ON contact_segments(account_id);
-- One segment per name per account (case-insensitive).
CREATE UNIQUE INDEX IF NOT EXISTS idx_contact_segments_account_name
  ON contact_segments(account_id, lower(trim(name)));

ALTER TABLE contact_segments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_segments_select ON contact_segments;
DROP POLICY IF EXISTS contact_segments_insert ON contact_segments;
DROP POLICY IF EXISTS contact_segments_update ON contact_segments;
DROP POLICY IF EXISTS contact_segments_delete ON contact_segments;
CREATE POLICY contact_segments_select ON contact_segments FOR SELECT
  USING (is_account_member(account_id));
CREATE POLICY contact_segments_insert ON contact_segments FOR INSERT
  WITH CHECK (is_account_member(account_id, 'agent'));
CREATE POLICY contact_segments_update ON contact_segments FOR UPDATE
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));
CREATE POLICY contact_segments_delete ON contact_segments FOR DELETE
  USING (is_account_member(account_id, 'agent'));

DROP TRIGGER IF EXISTS set_updated_at ON contact_segments;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON contact_segments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------
-- 2) CONTACT MERGE AUDIT + RPC
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contact_merge_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  survivor_contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  -- Loser row is deleted by the merge; keep its identity snapshot.
  loser_contact_id UUID NOT NULL,
  loser_phone TEXT,
  loser_name TEXT,
  merged_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_merge_audit_account
  ON contact_merge_audit(account_id, created_at DESC);

ALTER TABLE contact_merge_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contact_merge_audit_select ON contact_merge_audit;
CREATE POLICY contact_merge_audit_select ON contact_merge_audit FOR SELECT
  USING (is_account_member(account_id));
-- No INSERT/UPDATE/DELETE policies: only the SECURITY DEFINER RPC
-- below writes audit rows.

CREATE OR REPLACE FUNCTION public.merge_contacts(
  p_survivor UUID,
  p_loser UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_survivor contacts%ROWTYPE;
  v_loser    contacts%ROWTYPE;
  v_survivor_conv UUID;
  v_loser_conv    UUID;
  v_summary JSONB := '{}'::jsonb;
  v_count INTEGER;
BEGIN
  IF p_survivor IS NULL OR p_loser IS NULL OR p_survivor = p_loser THEN
    RAISE EXCEPTION 'merge_contacts: survivor and loser must differ';
  END IF;

  SELECT * INTO v_survivor FROM contacts WHERE id = p_survivor FOR UPDATE;
  SELECT * INTO v_loser    FROM contacts WHERE id = p_loser    FOR UPDATE;
  IF v_survivor.id IS NULL OR v_loser.id IS NULL THEN
    RAISE EXCEPTION 'merge_contacts: contact not found';
  END IF;
  IF v_survivor.account_id <> v_loser.account_id THEN
    RAISE EXCEPTION 'merge_contacts: contacts belong to different accounts';
  END IF;
  -- Caller must be agent+ in that account. auth.uid() is the end
  -- user even under SECURITY DEFINER.
  IF NOT is_account_member(v_survivor.account_id, 'agent') THEN
    RAISE EXCEPTION 'merge_contacts: not permitted';
  END IF;

  -- Fill blank survivor profile fields from the loser (never
  -- overwrite data the survivor already has).
  UPDATE contacts SET
    name       = COALESCE(NULLIF(trim(name), ''), v_loser.name),
    email      = COALESCE(NULLIF(trim(email), ''), v_loser.email),
    company    = COALESCE(NULLIF(trim(company), ''), v_loser.company),
    avatar_url = COALESCE(NULLIF(trim(avatar_url), ''), v_loser.avatar_url),
    updated_at = NOW()
  WHERE id = p_survivor;

  -- Conversations: unique per (account, contact) since 036. If both
  -- sides have one, fold the loser's thread into the survivor's
  -- (children list mirrors migration 036); otherwise just re-point.
  SELECT id INTO v_survivor_conv FROM conversations WHERE contact_id = p_survivor;
  SELECT id INTO v_loser_conv    FROM conversations WHERE contact_id = p_loser;

  IF v_survivor_conv IS NOT NULL AND v_loser_conv IS NOT NULL THEN
    UPDATE messages          SET conversation_id = v_survivor_conv WHERE conversation_id = v_loser_conv;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_summary := v_summary || jsonb_build_object('messages_moved', v_count);
    UPDATE message_reactions SET conversation_id = v_survivor_conv WHERE conversation_id = v_loser_conv;
    UPDATE deals             SET conversation_id = v_survivor_conv WHERE conversation_id = v_loser_conv;
    UPDATE flow_runs         SET conversation_id = v_survivor_conv WHERE conversation_id = v_loser_conv;
    UPDATE notifications     SET conversation_id = v_survivor_conv WHERE conversation_id = v_loser_conv;
    UPDATE ai_usage_log      SET conversation_id = v_survivor_conv WHERE conversation_id = v_loser_conv;

    UPDATE conversations c SET
      unread_count      = c.unread_count + COALESCE(l.unread_count, 0),
      last_message_text = COALESCE(lm.content_text, c.last_message_text),
      last_message_at   = COALESCE(lm.created_at, c.last_message_at),
      updated_at        = NOW()
    FROM conversations l
    LEFT JOIN LATERAL (
      SELECT content_text, created_at FROM messages
      WHERE conversation_id = v_survivor_conv
      ORDER BY created_at DESC LIMIT 1
    ) lm ON TRUE
    WHERE c.id = v_survivor_conv AND l.id = v_loser_conv;

    DELETE FROM conversations WHERE id = v_loser_conv;
    v_summary := v_summary || jsonb_build_object('conversation_merged', true);
  ELSIF v_loser_conv IS NOT NULL THEN
    UPDATE conversations SET contact_id = p_survivor WHERE id = v_loser_conv;
    v_summary := v_summary || jsonb_build_object('conversation_moved', true);
  END IF;

  -- Contact-scoped children (list mirrors migration 022).
  UPDATE contact_notes                 SET contact_id = p_survivor WHERE contact_id = p_loser;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('notes_moved', v_count);
  UPDATE deals                         SET contact_id = p_survivor WHERE contact_id = p_loser;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('deals_moved', v_count);
  UPDATE broadcast_recipients          SET contact_id = p_survivor WHERE contact_id = p_loser;
  UPDATE automation_logs               SET contact_id = p_survivor WHERE contact_id = p_loser;
  UPDATE automation_pending_executions SET contact_id = p_survivor WHERE contact_id = p_loser;
  UPDATE notifications                 SET contact_id = p_survivor WHERE contact_id = p_loser;

  -- UNIQUE(contact_id, tag_id): move tags the survivor lacks.
  UPDATE contact_tags ct SET contact_id = p_survivor
    WHERE ct.contact_id = p_loser
      AND NOT EXISTS (
        SELECT 1 FROM contact_tags s
        WHERE s.contact_id = p_survivor AND s.tag_id = ct.tag_id
      );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('tags_moved', v_count);
  DELETE FROM contact_tags WHERE contact_id = p_loser;

  -- UNIQUE(contact_id, custom_field_id): survivor's value wins.
  UPDATE contact_custom_values cv SET contact_id = p_survivor
    WHERE cv.contact_id = p_loser
      AND NOT EXISTS (
        SELECT 1 FROM contact_custom_values s
        WHERE s.contact_id = p_survivor AND s.custom_field_id = cv.custom_field_id
      );
  DELETE FROM contact_custom_values WHERE contact_id = p_loser;

  -- flow_runs partial UNIQUE on active runs: move non-active only;
  -- an active loser run is NULLed by its FK on loser deletion
  -- (same approach as migration 022).
  UPDATE flow_runs SET contact_id = p_survivor
    WHERE contact_id = p_loser AND status <> 'active';

  INSERT INTO contact_merge_audit (
    account_id, survivor_contact_id, loser_contact_id,
    loser_phone, loser_name, merged_by, summary
  ) VALUES (
    v_survivor.account_id, p_survivor, p_loser,
    v_loser.phone, v_loser.name, auth.uid(), v_summary
  );

  DELETE FROM contacts WHERE id = p_loser;

  RETURN v_summary || jsonb_build_object(
    'survivor_contact_id', p_survivor,
    'loser_contact_id', p_loser
  );
END;
$$;

ALTER FUNCTION public.merge_contacts(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.merge_contacts(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_contacts(UUID, UUID) TO authenticated;

-- ------------------------------------------------------------
-- 3) AUTOMATION COOLDOWN LOG STATUS
-- ------------------------------------------------------------
ALTER TABLE automation_logs
  DROP CONSTRAINT IF EXISTS automation_logs_status_check;
ALTER TABLE automation_logs
  ADD CONSTRAINT automation_logs_status_check
  CHECK (status IN ('success', 'partial', 'failed', 'skipped_cooldown'));
