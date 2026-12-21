ALTER TABLE organization_members
ADD COLUMN IF NOT EXISTS member_email text;

CREATE TABLE IF NOT EXISTS organization_member_invites (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'staff',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by_user_id text NOT NULL,
  CONSTRAINT organization_member_invites_role_check CHECK (
    role IN ('owner', 'admin', 'staff')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS organization_member_invites_org_email_idx
  ON organization_member_invites (organization_id, lower(email));