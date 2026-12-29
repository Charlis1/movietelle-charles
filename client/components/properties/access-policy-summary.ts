export function formatAccessPolicySummary(
  values: {
    requireRegistrationSubmitted: boolean;
    requireIdentityReviewed: boolean;
    requirePaymentCleared: boolean;
    hoursBeforeArrival: number;
  },
  prefix: "Default policy" | "Current policy" = "Default policy",
): string {
  const gates: string[] = [];
  if (values.requireRegistrationSubmitted) {
    gates.push("registration");
  }
  if (values.requireIdentityReviewed) {
    gates.push("ID review");
  }
  if (values.requirePaymentCleared) {
    gates.push("payment");
  }
  const hours = Number.isFinite(values.hoursBeforeArrival)
    ? values.hoursBeforeArrival
    : 0;
  const timing =
    hours === 0
      ? "immediately"
      : `${hours} ${hours === 1 ? "hour" : "hours"} before arrival`;
  if (gates.length === 0) {
    return `${prefix}: guests receive room access ${timing} with no manual approval gates required.`;
  }
  const gateText =
    gates.length === 1
      ? gates[0]
      : `${gates.slice(0, -1).join(", ")}, and ${gates[gates.length - 1]}`;
  return `${prefix}: guests receive room access ${timing} once ${gateText} ${gates.length === 1 ? "is" : "are"} cleared.`;
}
