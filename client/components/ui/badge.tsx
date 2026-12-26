import { cn } from "@/lib/cn";

export type BadgeTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line bg-canvas text-muted",
  primary: "border-primary/15 bg-primary/8 text-primary",
  success: "border-success/20 bg-success/10 text-success",
  warning: "border-warning/25 bg-warning/12 text-warning",
  danger: "border-danger/20 bg-danger/10 text-danger",
  info: "border-info/20 bg-info/10 text-info",
};

export type BadgeVariant = "pill" | "flat";

export function Badge({
  tone = "neutral",
  variant = "pill",
  className,
  children,
}: {
  tone?: BadgeTone;
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        variant === "flat" ? "rounded-control" : "rounded-full",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const statusTones: Record<string, BadgeTone> = {
  not_started: "neutral",
  in_progress: "info",
  submitted: "primary",
  under_review: "warning",
  ready_for_arrival: "success",
  checked_in: "success",
  checked_out: "neutral",
  expired: "danger",
  cancelled: "danger",
  paid: "success",
  partial: "warning",
  pending: "warning",
  overdue: "danger",
  refunded: "neutral",
  confirmed: "success",
  completed: "neutral",
  in_progress_task: "info",
  ready: "success",
  occupied: "info",
  cleaning: "warning",
  maintenance: "danger",
  blocked: "neutral",
  approved: "success",
  done: "success",
  PENDING_PAYMENT: "warning",
  CONFIRMED: "success",
  PAYMENT_FAILED: "danger",
  EXPIRED: "danger",
  CANCELLED: "danger",
  CHECKED_IN: "success",
  CHECKED_OUT: "neutral",
  NO_SHOW: "warning",
};

const statusLabels: Record<string, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  submitted: "Submitted",
  under_review: "Under review",
  ready_for_arrival: "Ready for arrival",
  checked_in: "Checked in",
  checked_out: "Checked out",
  expired: "Expired",
  cancelled: "Cancelled",
  partial: "Partial",
  paid: "Paid",
  pending: "Pending",
  overdue: "Overdue",
  refunded: "Refunded",
  confirmed: "Confirmed",
  completed: "Completed",
  ready: "Ready",
  occupied: "Occupied",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  blocked: "Blocked",
  approved: "Approved",
  in_progress_task: "In progress",
  done: "Done",
  PENDING_PAYMENT: "Pending payment",
  CONFIRMED: "Confirmed",
  PAYMENT_FAILED: "Payment failed",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
  CHECKED_IN: "Checked in",
  CHECKED_OUT: "Checked out",
  NO_SHOW: "No show",
};

export function StatusBadge({
  status,
  variant = "pill",
  className,
}: {
  status: string;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <Badge
      tone={statusTones[status] ?? "neutral"}
      variant={variant}
      className={className}
    >
      {variant === "pill" ? (
        <span
          className="size-1.5 rounded-full bg-current opacity-80"
          aria-hidden
        />
      ) : null}
      {statusLabels[status] ?? status}
    </Badge>
  );
}
