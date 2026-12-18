import { formatDateTime } from "@/lib/dates";
import type { Activity } from "@/types/domain";
import {
  CalendarDays,
  CircleCheck,
  CreditCard,
  DoorOpen,
  House,
  LogOut,
} from "lucide-react";

const icons: Record<Activity["type"], typeof House> = {
  arrival: DoorOpen,
  registration: CalendarDays,
  payment: CreditCard,
  housekeeping: House,
  checkout: LogOut,
};

export function ActivityFeed({ activities }: { activities: Activity[] }) {
  return (
    <div className="divide-y divide-line">
      {activities.slice(0, 7).map((item) => {
        const Icon = icons[item.type];
        return (
          <div key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-canvas text-muted">
              <Icon className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-[13px] font-medium text-ink">
                  {item.title}
                </p>
                <CircleCheck
                  className="size-3 shrink-0 text-success"
                  aria-hidden
                />
              </div>
              <p className="mt-0.5 text-xs leading-5 text-muted">
                {item.description}
              </p>
              <p className="mt-1 text-[10px] text-muted/80">
                {formatDateTime(item.at)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
