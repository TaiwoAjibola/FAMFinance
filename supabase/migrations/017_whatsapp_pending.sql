-- WhatsApp pending approval prompts (Bet 1).
--
-- When the WhatsApp assistant extracts an expense candidate, it creates the
-- capture in the household inbox (status needs_review) and opens a pending
-- prompt asking the user to confirm via reply ("ok").
--
-- The reply handler resolves the prompt; approving moves the capture into the
-- normal review-first commit flow (user confirms account in-app before any
-- ledger write happens).

CREATE TABLE IF NOT EXISTS whatsapp_pending_prompts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  sender_phone TEXT NOT NULL,
  capture_id UUID NOT NULL REFERENCES expense_captures(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'awaiting_reply'
    CHECK (status IN ('awaiting_reply', 'approved', 'dismissed', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_pending_household ON whatsapp_pending_prompts(household_id);

ALTER TABLE whatsapp_pending_prompts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view whatsapp pending prompts" ON whatsapp_pending_prompts;
CREATE POLICY "Members can view whatsapp pending prompts" ON whatsapp_pending_prompts FOR SELECT
  USING (is_household_member(household_id));

DROP POLICY IF EXISTS "Editors can manage whatsapp pending prompts" ON whatsapp_pending_prompts;
CREATE POLICY "Editors can manage whatsapp pending prompts" ON whatsapp_pending_prompts FOR ALL
  USING (is_household_editor(household_id))
  WITH CHECK (is_household_editor(household_id));
