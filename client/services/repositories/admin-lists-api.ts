import type {
  EnrichedReservation,
  GuestDirectoryEntry,
  PaymentLedgerEntry,
} from "@/services/selectors";
import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type PaginatedList<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  rangeStart: number;
  rangeEnd: number;
};

type GuestListRow = GuestDirectoryEntry & { reservationCount?: number };

async function fetchList<T>(
  path: string,
  params: Record<string, string | number>,
): Promise<PaginatedList<T>> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== undefined) {
      query.set(key, String(value));
    }
  }
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/lists/${path}?${query.toString()}`,
  );
  if (!response.ok) {
    await throwApiError(response, `Unable to load ${path} list.`);
  }
  return (await response.json()) as PaginatedList<T>;
}

export function fetchReservationsList(input: {
  page: number;
  pageSize: number;
  query: string;
  status: string;
  propertyId: string;
  today: string;
}) {
  return fetchList<EnrichedReservation>("reservations", input);
}

export function fetchGuestsList(input: {
  page: number;
  pageSize: number;
  query: string;
  idStatus: string;
  propertyId: string;
}) {
  return fetchList<GuestListRow>("guests", input);
}

export function fetchPaymentsList(input: {
  page: number;
  pageSize: number;
  query: string;
  status: string;
  method: string;
  propertyId: string;
}) {
  return fetchList<PaymentLedgerEntry>("payments", input);
}
