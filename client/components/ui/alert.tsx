import { cn } from "@/lib/cn";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";

export type AlertTone = "info" | "success" | "warning" | "danger";

const toneStyles: Record<AlertTone, string> = {
  info: "border-info/20 bg-info/6",
  success: "border-success/25 bg-success/8",
  warning: "border-warning/25 bg-warning/8",
  danger: "border-danger/20 bg-danger/8",
};

const iconStyles: Record<AlertTone, string> = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

const defaultIcons = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
} as const;

/**
 * Shared inline feedback pattern for notes, validation summaries, permission
 * explanations, and success messages. Toasts remain the transient counterpart.
 */
export function Alert({
  tone = "info",
  title,
  children,
  icon,
  action,
  className,
  role,
}: {
  tone?: AlertTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: React.ReactNode | false;
  action?: React.ReactNode;
  className?: string;
  role?: React.AriaRole;
}) {
  const Icon = defaultIcons[tone];
  const resolvedRole = role ?? (tone === "danger" ? "alert" : undefined);

  return (
    <div
      role={resolvedRole}
      className={cn(
        "flex items-start gap-2.5 rounded-control border p-3.5 text-xs leading-5",
        toneStyles[tone],
        className,
      )}
    >
      {icon === false ? null : (
        <span className={cn("mt-0.5 shrink-0", iconStyles[tone])}>
          {icon ?? <Icon className="size-4" aria-hidden />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {title ? (
          <p className="text-[13px] font-medium text-ink">{title}</p>
        ) : null}
        {children ? (
          <div className={cn(Boolean(title) && "mt-1", "text-muted")}>
            {children}
          </div>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
