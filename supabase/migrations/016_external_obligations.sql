-- External obligations (outside-the-home) for the household money desk.
--
-- Covers the co-founder-review "Bet 2" capabilities:
--   - Dependants / family support (parents, siblings) with scheduled support.
--   - Sibling pools (siblings co-funding parents' upkeep).
--   - Diaspora funders (relatives abroad funding specific obligations).
--   - Ajo / esusu / cooperative contribution schedules.
--   - Household staff wages (driver, nanny, cleaner) / advances / deductions.
--   - Counterparties (landlord, school, estate dues, church/association levies).

CREATE TABLE IF NOT EXISTS external_obligations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  obligation_type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'paid', 'overdue', 'waived')),
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_external_obligations_household ON external_obligations(household_id);

ALTER TABLE external_obligations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view external obligations" ON external_obligations;
CREATE POLICY "Members can view external obligations" ON external_obligations FOR SELECT
  USING (is_household_member(household_id));

DROP POLICY IF EXISTS "Editors can manage external obligations" ON external_obligations;
CREATE POLICY "Editors can manage external obligations" ON external_obligations FOR ALL
  USING (is_household_editor(household_id))
  WITH CHECK (is_household_editor(household_id));
