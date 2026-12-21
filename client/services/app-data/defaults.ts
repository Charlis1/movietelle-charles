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
  return {
    ...base,
    ...stored,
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
