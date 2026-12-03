-- ============================================================================
-- 021: Income allocation (envelopes) + extra cash inflows
--
-- Income is given a job at the top level: a share goes to spending, savings,
-- debt, obligations, a buffer, or a custom bucket. The amounts are derived
-- from the month's income, so no money is moved twice and existing account
-- balances stay the source of truth.
--
-- Extra cash (gifts, refunds, windfalls) is still an inflow, but it is marked
-- so the Income page can list it separately and explain where it came from.
-- ============================================================================

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS inflow_source TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS is_extra_income BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS allocation_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'Monthly plan',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (household_id, month)
);

CREATE TABLE IF NOT EXISTS allocation_lines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID NOT NULL REFERENCES allocation_plans(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'custom'
    CHECK (kind IN ('spending', 'savings', 'debt', 'obligations', 'buffer', 'custom')),
  percent NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (percent >= 0 AND percent <= 100),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_allocation_plans_household
  ON allocation_plans(household_id, month);
CREATE INDEX IF NOT EXISTS idx_allocation_lines_plan
  ON allocation_lines(plan_id, sort_order);

ALTER TABLE allocation_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE allocation_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view allocation plans" ON allocation_plans;
CREATE POLICY "Members can view allocation plans" ON allocation_plans FOR SELECT
  USING (is_household_member(household_id));

DROP POLICY IF EXISTS "Editors can manage allocation plans" ON allocation_plans;
CREATE POLICY "Editors can manage allocation plans" ON allocation_plans FOR ALL
  USING (is_household_editor(household_id))
  WITH CHECK (is_household_editor(household_id));

DROP POLICY IF EXISTS "Members can view allocation lines" ON allocation_lines;
CREATE POLICY "Members can view allocation lines" ON allocation_lines FOR SELECT
  USING (is_household_member(household_id));

DROP POLICY IF EXISTS "Editors can manage allocation lines" ON allocation_lines;
CREATE POLICY "Editors can manage allocation lines" ON allocation_lines FOR ALL
  USING (is_household_editor(household_id))
  WITH CHECK (is_household_editor(household_id));
