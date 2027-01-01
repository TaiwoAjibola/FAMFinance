CREATE OR REPLACE FUNCTION get_invitation_by_token(p_token TEXT)
RETURNS TABLE (
  id UUID,
  household_id UUID,
  email TEXT,
  role TEXT,
  status TEXT,
  expires_at TIMESTAMPTZ,
  household_name TEXT,
  invited_by_name TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    i.id,
    i.household_id,
    i.email,
    i.role,
    i.status,
    i.expires_at,
    h.name AS household_name,
    u.full_name AS invited_by_name
  FROM invitations i
  LEFT JOIN households h ON h.id = i.household_id
  LEFT JOIN users u ON u.id = i.invited_by
  WHERE i.token = p_token;
$$;

REVOKE ALL ON FUNCTION get_invitation_by_token(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_invitation_by_token(TEXT) TO anon, authenticated;

DROP POLICY IF EXISTS "Public can view invitation by token" ON invitations;
DROP POLICY IF EXISTS "Members can view invitations" ON invitations;



DROP POLICY IF EXISTS "Authenticated can insert own membership" ON household_members;
CREATE POLICY "Invite-backed self membership" ON household_members FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM invitations i
      WHERE i.household_id = household_members.household_id
        AND i.status = 'pending'
        AND i.expires_at > NOW()
        AND lower(i.email) = lower(auth.jwt() ->> 'email')
        AND i.role = household_members.role
    )
  );


DROP POLICY IF EXISTS "Members can manage budget groups" ON budget_groups;
CREATE POLICY "Editors can manage budget groups" ON budget_groups FOR ALL
  USING (is_household_editor(household_id))
  WITH CHECK (is_household_editor(household_id));


DROP POLICY IF EXISTS "System can insert notifications" ON notifications;
CREATE POLICY "Users can insert own notifications" ON notifications FOR INSERT
  WITH CHECK (user_id = auth.uid());
