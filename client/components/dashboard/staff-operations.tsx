"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { TaskCreateDialog } from "@/components/dashboard/task-create-dialog";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { StaffTask } from "@/controllers/domain-types";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { userFacingError } from "@/lib/api-error";
import { CheckCircle2, Plus } from "lucide-react";
import { useState } from "react";

const taskStatusMeta: Record<
  StaffTask["status"],
  { label: string; tone: BadgeTone; next?: StaffTask["status"] }
> = {
  pending: { label: "Queued", tone: "neutral", next: "in_progress" },
  in_progress: { label: "In progress", tone: "warning", next: "done" },
  done: { label: "Ready", tone: "success" },
};

const taskStatusOrder: Record<StaffTask["status"], number> = {
  in_progress: 0,
  pending: 1,
  done: 2,
};

export function StaffOperations() {
  const { data, updateTask } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const { isAdminOrOwner } = useActiveOrganizationRole();
  const { toast } = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  const scopedRooms = data.rooms.filter(
    (room) =>
      selectedPropertyId === "all" || room.propertyId === selectedPropertyId,
  );
  const scopedRoomIds = new Set(scopedRooms.map((room) => room.id));
  const scopedTasks = data.tasks
    .filter(
      (task) => selectedPropertyId === "all" || scopedRoomIds.has(task.roomId),
    )
    .toSorted((a, b) => taskStatusOrder[a.status] - taskStatusOrder[b.status]);

  const openTasks = scopedTasks.filter((task) => task.status !== "done");
  const readyRooms = scopedRooms.filter(
    (room) => room.status === "ready",
  ).length;

  return (
    <section aria-labelledby="room-staff-readiness-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-7">
        <h2
          id="room-staff-readiness-heading"
          className="font-heading text-lg font-normal text-ink"
        >
          Room &amp; staff readiness
        </h2>
        <div className="flex items-center gap-3">
          <p className="font-mono text-xs tabular-nums text-muted">
            {openTasks.length} open {openTasks.length === 1 ? "task" : "tasks"}{" "}
            · {readyRooms} {readyRooms === 1 ? "room" : "rooms"} ready
          </p>
          {isAdminOrOwner ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={!scopedRooms.length}
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" aria-hidden />
              New task
            </Button>
          ) : null}
        </div>
      </div>

      {scopedTasks.length > 0 ? (
        <ul className="divide-y divide-line bg-surface">
          {scopedTasks.slice(0, 5).map((task) => {
            const room = data.rooms.find((item) => item.id === task.roomId);
            const meta = taskStatusMeta[task.status];
            const isDone = task.status === "done";

            return (
              <li
                key={task.id}
                className="flex items-center justify-between gap-4 bg-surface px-6 py-3.5 transition-colors hover:bg-mt-bg-alt/60 sm:px-7"
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={
                      isDone
                        ? "truncate text-sm font-medium text-muted line-through"
                        : "truncate text-sm font-medium text-ink"
                    }
                  >
                    {room ? `${room.name} · ` : ""}
                    {task.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    Assigned to {task.assignee}
                  </p>
                </div>

                {meta.next ? (
                  <button
                    type="button"
                    onClick={() => {
                      void updateTask(task.id, {
                        status: meta.next as StaffTask["status"],
                      }).catch((error) => {
                        toast.error("Could not update task", {
                          description: userFacingError(
                            error,
                            "Try again shortly.",
                          ),
                        });
                      });
                    }}
                    aria-label={
                      task.status === "pending"
                        ? `Mark "${task.title}" as in progress`
                        : `Mark "${task.title}" as ready`
                    }
                    title={
                      task.status === "pending"
                        ? "Mark as in progress"
                        : "Mark as ready"
                    }
                    className="inline-flex min-h-9 shrink-0 items-center rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                  >
                    <Badge
                      tone={meta.tone}
                      className="rounded-control px-2 py-0.5 text-[11px] transition-opacity hover:opacity-80"
                    >
                      {meta.label}
                    </Badge>
                  </button>
                ) : (
                  <Badge
                    tone={meta.tone}
                    className="shrink-0 rounded-control px-2 py-0.5 text-[11px]"
                  >
                    {meta.label}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center justify-center bg-surface px-6 py-9 text-center">
          <span className="flex size-8 items-center justify-center rounded-control border border-line bg-canvas text-muted">
            <CheckCircle2 className="size-4" aria-hidden />
          </span>
          <p className="mt-2.5 text-sm font-medium text-ink">
            No open staff tasks
          </p>
          <p className="mt-1 text-xs text-muted">
            Housekeeping and maintenance assignments will appear here.
          </p>
          {isAdminOrOwner && scopedRooms.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-4 text-xs"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" aria-hidden />
              New task
            </Button>
          ) : null}
        </div>
      )}

      {createOpen ? (
        <TaskCreateDialog
          open={createOpen}
          defaultPropertyId={selectedPropertyId}
          onClose={() => setCreateOpen(false)}
        />
      ) : null}
    </section>
  );
}
