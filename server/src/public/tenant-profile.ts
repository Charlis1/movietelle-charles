import { asRecord } from "../lib/unknown.js";
import { fetchOrganizationPayload } from "../repositories/public-tenant-profiles.js";

export async function loadTenantProfile(input: {
  id: string;
  slug: string;
}): Promise<{ id: string; slug: string; name: string; tagline: string }> {
  const payload = asRecord(await fetchOrganizationPayload(input.id));
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : input.slug;
  const tagline =
    typeof payload.tagline === "string" ? payload.tagline.trim() : "";
  return { id: input.id, slug: input.slug, name, tagline };
}
