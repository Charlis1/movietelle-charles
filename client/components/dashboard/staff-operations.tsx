"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/dates";
import type { StaffTask } from "@/types/domain";
import { HeartHandshake, House, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";

const taskIcons: Record<StaffTask["type"], typeof House> = {
  housekeeping: House,
  maintenance: Wrench,
  assistance: HeartHandshake,
};

export function StaffOperations() {
  const { data, updateTask } = useAppData();
  const router = useRouter();
  const openTasks = data.tasks.filter((task) => task.status !== "done");
  const readyRooms = data.rooms.filter(
    (room) => room.status === "ready",
  ).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">Staff operations</h3>
          <p className="mt-0.5 text-xs text-muted">
            {openTasks.length} open tasks · {readyRooms} rooms ready
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => router.push("/rooms")}>
          Rooms
        </Button>
      </div>
      <div className="mt-4 divide-y divide-line">
        {data.tasks.slice(0, 5).map((task) => {
          const Icon = taskIcons[task.type];
          const done = task.status === "done";
          return (
            <div key={task.id} className="flex items-center gap-3 py-2.5">
              <span
                className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
                  done ? "bg-success/10 text-success" : "bg-canvas text-muted"
                }`}
              >
                <Icon className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate text-[13px] font-medium ${
                    done ? "text-muted line-through" : "text-ink"
                  }`}
                >
                  {task.title}
                </p>
                <p className="text-[11px] text-muted">
                  {task.assignee} · due {formatTime(task.dueAt)}
                </p>
              </div>
              {done ? (
                <Badge tone="success">Done</Badge>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateTask(task.id, {
                      status:
                        task.status === "pending" ? "in_progress" : "done",
                    })
                  }
                >
                  {task.status === "pending" ? "Start" : "Complete"}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {!data.tasks.length ? (
        <p className="py-6 text-center text-xs text-muted">
          No open staff tasks.
        </p>
      ) : null}
    </div>
  );
}
