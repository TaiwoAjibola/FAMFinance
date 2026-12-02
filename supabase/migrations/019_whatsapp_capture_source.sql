-- Add WhatsApp as an explicit expense-capture source.
--
-- The webhook previously reused the 'voice' source for typed messages, which
-- mislabelled the provenance of captures coming from the WhatsApp assistant.

ALTER TABLE expense_captures DROP CONSTRAINT IF EXISTS expense_captures_source_check;
ALTER TABLE expense_captures ADD CONSTRAINT expense_captures_source_check
  CHECK (source IN ('quick_entry', 'daily_summary', 'voice', 'import', 'manual', 'whatsapp'));
