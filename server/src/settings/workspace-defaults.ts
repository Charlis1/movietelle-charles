import { DEFAULT_MINIMUM_BOOKING_HOURS } from "../lib/dates.js";
import { asRecord } from "../lib/unknown.js";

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
  minimumHours: number;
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
    minimumHours: DEFAULT_MINIMUM_BOOKING_HOURS,
    cancellationPolicy: "",
  };
}

const NUMBER_RULES: Record<
  string,
  { min: number; max: number; integer?: boolean }
> = {
  depositValue: { min: 0, max: 1_000_000 },
  holdMinutes: { min: 1, max: 1440, integer: true },
  minimumHours: { min: 1, max: 24, integer: true },
  taxRatePercent: { min: 0, max: 100 },
  registrationReminderHours: { min: 0, max: 8760 },
  checkOutReminderHours: { min: 0, max: 8760 },
};

const STRING_KEYS = [
  "propertyName",
  "supportEmail",
  "supportPhone",
  "cancellationPolicy",
] as const;

/** Returns an error message, or null when the patch is valid. */
export function validateWorkspaceSettingsPatch(
  patch: Record<string, unknown>,
): string | null {
  for (const [key, rule] of Object.entries(NUMBER_RULES)) {
    if (patch[key] === undefined) {
      continue;
    }
    const value = patch[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < rule.min ||
      value > rule.max ||
      (rule.integer && !Number.isInteger(value))
    ) {
      return `${key} must be a ${rule.integer ? "whole " : ""}number between ${rule.min} and ${rule.max}.`;
    }
  }
  if (
    patch.depositPolicy !== undefined &&
    patch.depositPolicy !== "percentage" &&
    patch.depositPolicy !== "fixed"
  ) {
    return "depositPolicy must be 'percentage' or 'fixed'.";
  }
  if (
    patch.depositPolicy === "percentage" &&
    typeof patch.depositValue === "number" &&
    patch.depositValue > 100
  ) {
    return "depositValue must be between 0 and 100 when depositPolicy is 'percentage'.";
  }
  for (const key of ["requireIdUpload", "autoReleaseAccess"] as const) {
    if (patch[key] !== undefined && typeof patch[key] !== "boolean") {
      return `${key} must be a boolean.`;
    }
  }
  for (const key of STRING_KEYS) {
    const value = patch[key];
    if (
      value !== undefined &&
      (typeof value !== "string" || value.length > 2000)
    ) {
      return `${key} must be a string under 2000 characters.`;
    }
  }
  if (patch.notifications !== undefined) {
    const notifications = patch.notifications;
    if (
      !notifications ||
      typeof notifications !== "object" ||
      Array.isArray(notifications)
    ) {
      return "notifications must be an object.";
    }
    for (const [key, value] of Object.entries(
      notifications as Record<string, unknown>,
    )) {
      if (typeof value !== "boolean") {
        return `notifications.${key} must be a boolean.`;
      }
    }
  }
  return null;
}

export function mergeWorkspaceSettings(
  stored: Record<string, unknown> | undefined,
): WorkspaceSettings {
  const base = defaultWorkspaceSettings();
  const payload = asRecord(stored);
  const notifications = asRecord(payload.notifications);
  const minimumHours =
    typeof payload.minimumHours === "number" &&
    Number.isInteger(payload.minimumHours) &&
    payload.minimumHours >= 1 &&
    payload.minimumHours <= 24
      ? payload.minimumHours
      : base.minimumHours;
  return {
    ...base,
    ...payload,
    minimumHours,
    notifications: {
      ...base.notifications,
      ...(notifications as Partial<WorkspaceSettings["notifications"]>),
    },
  } as WorkspaceSettings;
}
