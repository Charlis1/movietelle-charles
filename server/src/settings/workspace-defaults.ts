export type WorkspaceSettings = {
  propertyName: string;
  supportEmail: string;
  supportPhone: string;
  requireIdUpload: boolean;
  autoReleaseAccess: boolean;
  registrationReminderHours: number;
  checkOutReminderHours: number;
  notifications: {
    newRegistration: boolean;
    arrival: boolean;
    payment: boolean;
    housekeeping: boolean;
  };
  depositPolicy: "percentage" | "fixed";
  depositValue: number;
  holdMinutes: number;
  taxRatePercent: number;
  cancellationPolicy: string;
};

export function defaultWorkspaceSettings(): WorkspaceSettings {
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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function mergeWorkspaceSettings(
  stored: Record<string, unknown> | undefined,
): WorkspaceSettings {
  const base = defaultWorkspaceSettings();
  const payload = asRecord(stored);
  const notifications = asRecord(payload.notifications);
  return {
    ...base,
    ...payload,
    notifications: {
      ...base.notifications,
      ...(notifications as Partial<WorkspaceSettings["notifications"]>),
    },
  } as WorkspaceSettings;
}
