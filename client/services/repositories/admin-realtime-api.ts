import type { SealedLiveQuery } from "@neon/realtime/client";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type AdminQueueLiveRow = {
  id: string;
  operational_status: string;
  booking_status: string;
  property_id: string;
  check_in: string;
  registration_status: string;
};

export async function httpSealAdminQueuesLiveQuery(propertyId?: string) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/realtime/admin-queues/seal`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId: propertyId && propertyId !== "all" ? propertyId : undefined,
      }),
    },
  );
  const body = (await response.json().catch(() => null)) as
    | SealedLiveQuery<AdminQueueLiveRow>
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    const message = body && "error" in body ? body.error?.message : undefined;
    throw new Error(message ?? "Unable to start live admin queue updates.");
  }
  return body as SealedLiveQuery<AdminQueueLiveRow>;
}
