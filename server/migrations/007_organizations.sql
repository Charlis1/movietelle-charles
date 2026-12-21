CREATE TABLE IF NOT EXISTS organizations (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS organization_id text REFERENCES organizations (id);

INSERT INTO organizations (id, slug, payload)
VALUES (
  'org_default',
  'default',
  '{"name":"Default workspace"}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

UPDATE properties
SET organization_id = 'org_default'
WHERE organization_id IS NULL;

ALTER TABLE properties
  ALTER COLUMN organization_id SET DEFAULT 'org_default';

ALTER TABLE properties
  ALTER COLUMN organization_id SET NOT NULL;

INSERT INTO app_settings (id, payload)
SELECT 'org_default', payload
FROM app_settings
WHERE id = 'workspace'
ON CONFLICT (id) DO UPDATE
SET payload = EXCLUDED.payload;

DELETE FROM app_settings WHERE id = 'workspace';