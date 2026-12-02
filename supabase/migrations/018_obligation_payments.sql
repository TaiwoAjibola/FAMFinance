-- Obligation payments (Bet 3: payment rails / "pay from ledger").
--
-- Records individual payments made against an external obligation
-- (school fees, family support, bills, tokens, staff wages, etc.). A payment:
--   - creates a linked ledger expense transaction (pay-from-ledger semantics),
--   - optionally debits the chosen household account,
--   - marks the obligation as paid.
--
-- The licensed payment rail (bank/mobile-money partner API) will eventually sit
-- between the confirmation and the ledger write; the obligation_payments table
-- is where that integration lands.

CREATE TABLE IF NOT EXISTS obligation_payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  obligation_id UUID NOT NULL REFERENCES external_obligations(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  account_id UUID REFERENCES accounts(id),
  notes TEXT,
  transaction_id UUID REFERENCES transactions(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_obligation_payments_household ON obligation_payments(household_id);

ALTER TABLE obligation_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can manage obligation payments" ON obligation_payments;
CREATE POLICY "Members can manage obligation payments" ON obligation_payments FOR ALL
  USING (obligation_id IN (
    SELECT id FROM external_obligations WHERE is_household_member(household_id)
  ));
