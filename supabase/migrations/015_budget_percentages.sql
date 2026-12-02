-- Add percent-of-income allocations to budget items
ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS percent_of_income numeric;
