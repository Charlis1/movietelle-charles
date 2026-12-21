CREATE TABLE IF NOT EXISTS organization_members (
  user_id text NOT NULL,
  organization_id text NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, organization_id),
  CONSTRAINT organization_members_role_check CHECK (
    role IN ('owner', 'admin', 'staff')
  )
);

CREATE INDEX IF NOT EXISTS organization_members_organization_id_idx
  ON organization_members (organization_id);