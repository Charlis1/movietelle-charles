import { AccessStatus } from "@/components/guest/access-status";
import { StaySummary } from "@/components/guest/stay-summary";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type {
  AppData,
  Property,
  Reservation,
  Room,
} from "@/controllers/domain-types";
import { CircleCheck, Clock3, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";

export function SubmissionConfirmation({
  data,
  reservation,
  property,
  room,
  guestName,
  email,
}: {
  data: AppData;
  reservation: Reservation;
  property: Property;
  room: Room;
  guestName: string;
  email: string;
}) {
  const firstName = guestName.trim().split(/\s+/)[0] || "Guest";
  const isCheckedOut = reservation.operationalStatus === "checked_out";
  const isCheckedIn = reservation.operationalStatus === "checked_in";
  const isReadyForArrival =
    reservation.operationalStatus === "ready_for_arrival";

  const statusCopy = isCheckedOut
    ? {
        badge: "Stay completed",
        headline: `Thanks for staying with us, ${firstName}.`,
        description: `Your stay at ${property.name} has been checked out and recorded.`,
        banner: null,
      }
    : isCheckedIn
      ? {
          badge: "Checked in",
          headline: `Welcome to ${property.name}, ${firstName}.`,
          description:
            "Your arrival has been confirmed by staff. Your stay details and access information are listed below.",
          banner: {
            tone: "success" as const,
            strong: "Your arrival is confirmed.",
            body: "When you are ready to depart, use the self check-out link below.",
          },
        }
      : isReadyForArrival
        ? {
            badge: "Approved for arrival",
            headline: `You're ready for arrival, ${firstName}.`,
            description: `Your identity for ${property.name} has been reviewed. Check the access status panel below for your room instructions.`,
            banner: {
              tone: "info" as const,
              strong: "Arrival check-in is confirmed on site.",
              body: "Registration is complete. Staff will mark your stay as checked in when you arrive.",
            },
          }
        : {
            badge: "Registration submitted",
            headline: `You're all set, ${firstName}.`,
            description: `We received your registration for ${property.name}. A staff member will review your ID and release your room access once every condition is satisfied.`,
            banner: {
              tone: "info" as const,
              strong: "You are not checked in yet.",
              body: "Registration and check-in are separate events. Arrival is confirmed by staff, never by this form alone.",
            },
          };

  const steps = [
    { label: "Registration submitted", done: true },
    {
      label: "Staff reviews your ID",
      done: reservation.registrationStatus === "approved",
    },
    {
      label: "Arrival confirmed",
      done: isCheckedIn || isCheckedOut,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card className="overflow-hidden">
        <div className="flex flex-col items-center px-5 py-10 text-center sm:px-10">
          <span className="flex size-14 items-center justify-center rounded-full bg-success/12 text-success">
            <CircleCheck className="size-7" aria-hidden />
          </span>
          <Badge tone="success" className="mt-5">
            {statusCopy.badge}
          </Badge>
          <h1 className="mt-4 text-balance text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
            {statusCopy.headline}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-muted">
            {statusCopy.description}
          </p>
          {statusCopy.banner ? (
            <div
              className={`mt-4 flex items-start gap-2 rounded-control border px-4 py-3 text-left text-xs leading-5 text-ink ${
                statusCopy.banner.tone === "success"
                  ? "border-success/25 bg-success/8"
                  : "border-primary/15 bg-primary/5"
              }`}
            >
              {statusCopy.banner.tone === "success" ? (
                <CircleCheck
                  className="mt-0.5 size-4 shrink-0 text-success"
                  aria-hidden
                />
              ) : (
                <Clock3
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden
                />
              )}
              <p>
                <strong className="font-semibold">
                  {statusCopy.banner.strong}
                </strong>{" "}
                {statusCopy.banner.body}
              </p>
            </div>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link
              href="/check-in"
              className={buttonStyles({ size: "sm", className: "text-xs" })}
            >
              Back to check-in portal
            </Link>
            <Link
              href={`/check-out/${reservation.token}`}
              className={buttonStyles({
                variant: isCheckedIn ? "primary" : "secondary",
                size: "sm",
                className: "text-xs",
              })}
            >
              {isCheckedIn ? "Go to self check-out" : "View check-out details"}
            </Link>
          </div>
        </div>

        <div className="border-t border-line bg-canvas/40 px-5 py-5 sm:px-10">
          <div className="mx-auto max-w-xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-ink">
                What happens next
              </h2>
              <span className="text-[11px] text-muted">{reservation.code}</span>
            </div>
            <ol className="space-y-3">
              {steps.map((step, index) => (
                <li
                  key={step.label}
                  className="flex items-center gap-3 text-xs"
                >
                  <span
                    className={`flex size-5 items-center justify-center rounded-full text-[10px] font-semibold ${
                      step.done
                        ? "bg-success/12 text-success"
                        : "border border-line bg-surface text-muted"
                    }`}
                  >
                    {step.done ? (
                      <CircleCheck className="size-3" aria-hidden />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className={step.done ? "text-ink" : "text-muted"}>
                    {step.label}
                  </span>
                  {!step.done && index === 1 ? (
                    <Badge tone="warning" className="ml-auto">
                      In queue
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ol>
            <p className="mt-4 flex items-center gap-2 text-[11px] text-muted">
              <Mail className="size-3.5" aria-hidden />
              Bookmark this link for live arrival and access updates ({email}).
            </p>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <StaySummary
          reservation={reservation}
          property={property}
          room={room}
          guestName={guestName}
          compact
        />
        <AccessStatus
          data={data}
          reservation={reservation}
          property={property}
        />
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
        <ShieldCheck className="size-3.5 text-success" aria-hidden />
        Your registration is saved to the workspace. Staff review identity
        before access is released.
      </p>
    </div>
  );
}
