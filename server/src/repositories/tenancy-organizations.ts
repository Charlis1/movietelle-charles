import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";

export async function findOrganizationBySlug(
  slug: string,
): Promise<{ id: string; slug: string } | null> {
  const result = await pool.query<{ id: string; slug: string }>(
    `SELECT id, slug FROM organizations WHERE slug = $1`,
    [slug],
  );
  return result.rows[0] ?? null;
}

export async function organizationSlugExists(slug: string): Promise<boolean> {
  const result = await pool.query(
    "SELECT 1 FROM organizations WHERE slug = $1",
    [slug],
  );
  return Boolean(result.rowCount);
}

export async function userHasOrganization(userId: string): Promise<boolean> {
  const result = await pool.query(
    "SELECT 1 FROM organization_members WHERE user_id = $1 LIMIT 1",
    [userId],
  );
  return Boolean(result.rowCount);
}

export async function findOrganizationForUser(
  userId: string,
): Promise<{ id: string; slug: string } | null> {
  const result = await pool.query<{ id: string; slug: string }>(
    `SELECT o.id, o.slug
     FROM organizations o
     INNER JOIN organization_members m ON m.organization_id = o.id
     WHERE m.user_id = $1
     ORDER BY m.created_at ASC
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

export async function findOrganizationPayloadById(
  organizationId: string,
): Promise<{ payload: unknown } | null> {
  const result = await pool.query<{ payload: unknown }>(
    `SELECT payload FROM organizations WHERE id = $1`,
    [organizationId],
  );
  return result.rows[0] ?? null;
}

export async function findOrganizationSlugAndPayloadById(
  organizationId: string,
): Promise<{ slug: string; payload: unknown } | null> {
  const result = await pool.query<{ slug: string; payload: unknown }>(
    `SELECT slug, payload FROM organizations WHERE id = $1`,
    [organizationId],
  );
  return result.rows[0] ?? null;
}

export async function updateOrganizationPayload(
  organizationId: string,
  patchJson: string,
): Promise<{ slug: string; payload: unknown } | null> {
  const updated = await pool.query<{ slug: string; payload: unknown }>(
    `UPDATE organizations
     SET payload = payload || $2::jsonb
     WHERE id = $1
     RETURNING slug, payload`,
    [organizationId, patchJson],
  );
  return updated.rows[0] ?? null;
}

export async function findAppSettingsPayloadById(
  id: string,
): Promise<{ payload: unknown } | null> {
  const result = await pool.query<{ payload: unknown }>(
    `SELECT payload FROM app_settings WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function upsertAppSettingsPayload(
  id: string,
  payloadJson: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [id, payloadJson],
  );
}

export async function insertOrganizationWithSettingsAndOwner(input: {
  id: string;
  slug: string;
  organizationPayloadJson: string;
  settingsJson: string;
  creatorUserId: string | null;
}): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO organizations (id, slug, payload) VALUES ($1, $2, $3::jsonb)`,
      [input.id, input.slug, input.organizationPayloadJson],
    );
    await client.query(
      `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)`,
      [input.id, input.settingsJson],
    );
    if (input.creatorUserId) {
      await client.query(
        `INSERT INTO organization_members (user_id, organization_id, role)
         VALUES ($1, $2, 'owner')`,
        [input.creatorUserId, input.id],
      );
    }
  });
}
