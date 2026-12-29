"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { formatCurrency } from "@/lib/format";
import {
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  Search,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export function HeaderSearch() {
  const router = useRouter();
  const deskHref = useHostDeskHref();
  const { data } = useAppData();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return [];
    }
    const guestName = (guestId: string) =>
      data.guests.find((guest) => guest.id === guestId)?.fullName ?? "";

    return [
      ...data.reservations
        .filter(
          (reservation) =>
            reservation.code.toLowerCase().includes(term) ||
            guestName(reservation.guestId).toLowerCase().includes(term),
        )
        .slice(0, 5)
        .map((reservation) => ({
          id: reservation.id,
          icon: <CalendarDays className="size-4 text-muted" aria-hidden />,
          title: `${reservation.code} · ${guestName(reservation.guestId)}`,
          subtitle: `${formatCurrency(reservation.totalAmount)} · ${reservation.operationalStatus.replaceAll("_", " ")}`,
          href: deskHref(`/reservations?reservation=${reservation.id}`),
        })),
      ...data.guests
        .filter(
          (guest) =>
            guest.fullName.toLowerCase().includes(term) ||
            guest.email.toLowerCase().includes(term),
        )
        .slice(0, 4)
        .map((guest) => ({
          id: guest.id,
          icon: <UserRound className="size-4 text-muted" aria-hidden />,
          title: guest.fullName,
          subtitle: guest.email,
          href: deskHref(`/guests?guest=${guest.id}`),
        })),
      ...data.properties
        .filter((property) => property.name.toLowerCase().includes(term))
        .slice(0, 3)
        .map((property) => ({
          id: property.id,
          icon: <BedDouble className="size-4 text-muted" aria-hidden />,
          title: property.name,
          subtitle: [property.city, property.province]
            .filter(Boolean)
            .join(", "),
          href: deskHref(`/admin/properties/${property.id}`),
        })),
    ];
  }, [data, query, deskHref]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 w-64 items-center gap-2 rounded-control border border-line bg-canvas/60 px-3 text-left text-xs whitespace-nowrap text-muted transition-colors hover:bg-surface md:flex lg:w-72"
      >
        <Search className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          Search reservations, guests…
        </span>
        <kbd className="shrink-0 rounded-control border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted">
          ⌘K
        </kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="rounded-control p-2 text-muted transition-colors hover:bg-canvas hover:text-ink md:hidden"
      >
        <Search className="size-4" aria-hidden />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Search Movietelle"
        description="Find a reservation, guest, or property instantly."
      >
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by booking code, guest name, or property"
          aria-label="Search query"
        />
        <div className="mt-4">
          {query.trim() ? (
            results.length ? (
              <div className="divide-y divide-line">
                {results.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    onClick={() => go(result.href)}
                    className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-canvas/70"
                  >
                    {result.icon}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">
                        {result.title}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {result.subtitle}
                      </span>
                    </span>
                    <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                className="py-8"
                title={`No matches for “${query}”`}
                description="Try a different booking code, guest name, or property."
              />
            )
          ) : (
            <EmptyState
              className="py-8"
              title="Start typing to search"
              description="Search across reservations, guests, and properties."
            />
          )}
        </div>
      </Dialog>
    </>
  );
}
