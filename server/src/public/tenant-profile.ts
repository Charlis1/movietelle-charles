import { pool } from "../db.js";
import { asRecord } from "../lib/unknown.js";

export async function loadTenantProfile(input: {
  id: string;
  slug: string;
}): Promise<{ id: string; slug: string; name: string; tagline: string }> {
  const row = await pool.query<{ payload: Record<string, unknown> }>(
    "SELECT payload FROM organizations WHERE id = $1",
    [input.id],
  );
  const payload = asRecord(row.rows[0]?.payload);
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : input.slug;
  const tagline =
    typeof payload.tagline === "string" ? payload.tagline.trim() : "";
  return { id: input.id, slug: input.slug, name, tagline };
}
