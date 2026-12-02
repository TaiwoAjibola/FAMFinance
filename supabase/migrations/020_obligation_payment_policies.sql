-- Align obligation-payment permissions with external obligations.
--
-- Migration 018 used a single member-level FOR ALL policy, which let viewers
-- insert/update/delete payment rows. Reads stay member-wide; writes should match
-- the editor-only policy on external_obligations.

DROP POLICY IF EXISTS "Members can manage obligation payments" ON obligation_payments;
DROP POLICY IF EXISTS "Members can view obligation payments" ON obligation_payments;
DROP POLICY IF EXISTS "Editors can manage obligation payments" ON obligation_payments;

CREATE POLICY "Members can view obligation payments" ON obligation_payments FOR SELECT
  USING (obligation_id IN (
    SELECT id FROM external_obligations WHERE is_household_member(household_id)
  ));

CREATE POLICY "Editors can manage obligation payments" ON obligation_payments FOR ALL
  USING (obligation_id IN (
    SELECT id FROM external_obligations WHERE is_household_editor(household_id)
  ))
  WITH CHECK (obligation_id IN (
    SELECT id FROM external_obligations WHERE is_household_editor(household_id)
  ));
