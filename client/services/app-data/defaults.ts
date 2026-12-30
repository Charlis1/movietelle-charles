import { DEFAULT_MINIMUM_BOOKING_HOURS } from "@/lib/dates";
import type { AppData } from "@/types/domain";

export function defaultWorkspaceSettings(): AppData["settings"] {
  return {
    propertyName: "Portfolio",
    supportEmail: "",
    supportPhone: "",
    requireIdUpload: true,
    autoReleaseAccess: false,
    registrationReminderHours: 48,
    checkOutReminderHours: 24,
    notifications: {
      newRegistration: true,
      arrival: true,
      payment: true,
      housekeeping: false,
    },
    depositPolicy: "percentage",
    depositValue: 30,
    holdMinutes: 15,
    taxRatePercent: 12,
    minimumHours: DEFAULT_MINIMUM_BOOKING_HOURS,
    cancellationPolicy: "",
  };
}

export function mergeWorkspaceSettings(
  partial?: Partial<AppData["settings"]> | Record<string, unknown>,
): AppData["settings"] {
  const base = defaultWorkspaceSettings();
  if (!partial || typeof partial !== "object") {
    return base;
  }
  const stored = partial as Partial<AppData["settings"]>;
  const minimumHours =
    typeof stored.minimumHours === "number" &&
    Number.isInteger(stored.minimumHours) &&
    stored.minimumHours >= 1 &&
    stored.minimumHours <= 24
      ? stored.minimumHours
      : base.minimumHours;
  return {
    ...base,
    ...stored,
    minimumHours,
    notifications: {
      ...base.notifications,
      ...stored.notifications,
    },
  };
}

export function emptyAppData(): AppData {
  return {
    properties: [],
    roomTypes: [],
    rooms: [],
    guests: [],
    registrations: [],
    reservations: [],
    payments: [],
    checkIns: [],
    checkOuts: [],
    activities: [],
    tasks: [],
    bookingHolds: [],
    roomBlocks: [],
    bookingAttempts: [],
    paymentTransactions: [],
    settings: defaultWorkspaceSettings(),
  };
}
