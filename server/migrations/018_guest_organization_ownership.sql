-- Guest profiles are tenant-owned. A guest row belongs to exactly one
-- organization, and reservations may only reference a guest from the same
-- organization as the reservation's property.

ALTER TABLE guests
  ADD COLUMN IF NOT EXISTS organization_id text REFERENCES organizations (id);

DO $$
DECLARE
  guest_row record;
  org_row record;
  new_guest_id text;
BEGIN
  -- A database should always have at least one organization before guests can
  -- be made tenant-owned (migration 007 normally creates the default one).
  IF EXISTS (SELECT 1 FROM guests)
     AND NOT EXISTS (SELECT 1 FROM organizations) THEN
    INSERT INTO organizations (id, slug, payload)
    VALUES ('org_default', 'default', '{"name":"Default workspace"}'::jsonb);
  END IF;

  -- Guests without any reservation belong to the default workspace, or the
  -- first existing organization when the default row was removed.
  UPDATE guests
  SET organization_id = COALESCE(
    (SELECT id FROM organizations WHERE id = 'org_default'),
    (SELECT id FROM organizations ORDER BY id LIMIT 1)
  )
  WHERE organization_id IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM reservations r WHERE r.guest_id = guests.id
    );

  -- Give each remaining guest a primary owner before splitting cross-tenant
  -- reservation links.
  UPDATE guests g
  SET organization_id = owner.organization_id
  FROM (
    SELECT r.guest_id, MIN(p.organization_id) AS organization_id
    FROM reservations r
    JOIN properties p ON p.id = r.property_id
    GROUP BY r.guest_id
  ) owner
  WHERE g.id = owner.guest_id
    AND g.organization_id IS NULL;

  -- A guest previously shared by several organizations is duplicated per
  -- additional organization, and that organization's reservations are moved
  -- to the copy. Profile fields are never merged across tenants.
  FOR guest_row IN
    SELECT g.id, g.organization_id
    FROM guests g
    WHERE g.organization_id IS NOT NULL
  LOOP
    FOR org_row IN
      SELECT DISTINCT p.organization_id
      FROM reservations r
      JOIN properties p ON p.id = r.property_id
      WHERE r.guest_id = guest_row.id
        AND p.organization_id <> guest_row.organization_id
    LOOP
      new_guest_id :=
        guest_row.id || '_org_' || substr(md5(org_row.organization_id), 1, 12);

      INSERT INTO guests (id, organization_id, payload)
      SELECT
        new_guest_id,
        org_row.organization_id,
        jsonb_set(payload, '{id}', to_jsonb(new_guest_id), true)
      FROM guests
      WHERE id = guest_row.id
      ON CONFLICT (id) DO NOTHING;

      UPDATE reservations r
      SET
        guest_id = new_guest_id,
        payload = jsonb_set(
          r.payload,
          '{guestId}',
          to_jsonb(new_guest_id),
          true
        )
      FROM properties p
      WHERE r.guest_id = guest_row.id
        AND p.id = r.property_id
        AND p.organization_id = org_row.organization_id;
    END LOOP;
  END LOOP;

  -- Final fallback for databases without the default workspace row.
  UPDATE guests
  SET organization_id = (
    SELECT id FROM organizations ORDER BY id LIMIT 1
  )
  WHERE organization_id IS NULL;
END $$;

ALTER TABLE guests ALTER COLUMN organization_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS guests_organization_id_idx
  ON guests (organization_id);

CREATE OR REPLACE FUNCTION movietelle_assert_reservation_guest_organization()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  guest_organization text;
  property_organization text;
BEGIN
  SELECT organization_id INTO guest_organization
  FROM guests
  WHERE id = NEW.guest_id;

  SELECT organization_id INTO property_organization
  FROM properties
  WHERE id = NEW.property_id;

  IF guest_organization IS DISTINCT FROM property_organization THEN
    RAISE EXCEPTION
      'Reservation guest % belongs to organization %, not property organization %',
      NEW.guest_id,
      guest_organization,
      property_organization;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reservations_guest_organization_check
  ON reservations;

CREATE TRIGGER reservations_guest_organization_check
  BEFORE INSERT OR UPDATE OF guest_id, property_id ON reservations
  FOR EACH ROW
  EXECUTE FUNCTION movietelle_assert_reservation_guest_organization();
