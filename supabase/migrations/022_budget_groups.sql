-- ============================================================================
-- 022: Budget groups — percentage categories that contain budget items
--
-- A monthly budget is planned top-down: named percentage categories first
-- (Essentials, Fun, Debt, Savings, Investment, Holding cash...), then the
-- individual items live inside each category (which debt is being paid,
-- what the saving is for, where the fun money goes). The group percent is
-- the household's own rule; item amounts derive from it as items are added,
-- and edits to the percent re-derive percent-based items for that month.
--
-- Existing items keep their amounts: they land in an "Ungrouped" group
-- (percent null) so nothing is silently re-planned. percent_of_income on
-- items continues to work exactly as before.
-- ============================================================================

CREATE TABLE IF NOT EXISTS budget_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  budget_id UUID NOT NULL REFERENCES monthly_budgets(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  percent NUMERIC(5,2) CHECK (percent IS NULL OR (percent >= 0 AND percent <= 100)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_groups_budget
  ON budget_groups(budget_id, sort_order);

ALTER TABLE budget_groups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view budget groups" ON budget_groups;
CREATE POLICY "Members can view budget groups" ON budget_groups FOR SELECT
  USING (household_id IN (SELECT household_id FROM household_members WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Members can manage budget groups" ON budget_groups;
CREATE POLICY "Members can manage budget groups" ON budget_groups FOR ALL
  USING (household_id IN (SELECT household_id FROM household_members WHERE user_id = auth.uid()))
  WITH CHECK (household_id IN (SELECT household_id FROM household_members WHERE user_id = auth.uid()));

-- Items gain an optional home group plus optional links to the real-world
-- thing they fund (a debt being repaid, a savings goal being built).
ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES budget_groups(id) ON DELETE SET NULL;
ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS debt_id UUID REFERENCES debts(id) ON DELETE SET NULL;
ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS savings_goal_id UUID REFERENCES savings_goals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_budget_items_group ON budget_items(group_id);

-- Backfill: one Ungrouped group per existing budget that has items, and
-- move those items into it. Amounts and percents are untouched.
INSERT INTO budget_groups (budget_id, household_id, name, percent, sort_order)
SELECT DISTINCT b.id, b.household_id, 'Ungrouped'::text, NULL::numeric, 0
FROM monthly_budgets b
JOIN budget_items i ON i.budget_id = b.id
WHERE NOT EXISTS (
  SELECT 1 FROM budget_groups g WHERE g.budget_id = b.id AND g.name = 'Ungrouped'
);

UPDATE budget_items i
SET group_id = g.id
FROM budget_groups g
WHERE g.budget_id = i.budget_id AND g.name = 'Ungrouped' AND i.group_id IS NULL;
