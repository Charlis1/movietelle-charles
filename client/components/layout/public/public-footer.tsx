import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { defaultWorkspaceSettings } from "@/services/app-data/defaults";

export function PublicFooter() {
  const settings = defaultWorkspaceSettings();
  return (
    <footer className="mt-auto bg-primary text-white">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="text-[15px] font-semibold tracking-[-0.01em]">
            Movietelle
          </p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-white/70">
            Thoughtfully managed stays across the Philippines. Book directly
            with the people who look after the rooms.
          </p>
          <div className="mt-5 flex flex-col gap-2 text-xs text-white/70">
            <span className="flex items-center gap-2">
              <Phone className="size-3.5" aria-hidden />
              {settings.supportPhone}
            </span>
            <span className="flex items-center gap-2">
              <Mail className="size-3.5" aria-hidden />
              {settings.supportEmail}
            </span>
            <span className="flex items-center gap-2">
              <MapPin className="size-3.5" aria-hidden />
              Metro Manila &amp; beyond
            </span>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-white/50 uppercase">
            Book
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-white/80">
            <li>
              <Link href="/properties" className="hover:text-white">
                Browse properties
              </Link>
            </li>
            <li>
              <Link href="/search" className="hover:text-white">
                Check availability
              </Link>
            </li>
            <li>
              <Link href="/#why-book-direct" className="hover:text-white">
                Why book direct
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-white/50 uppercase">
            Stay
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-white/80">
            <li>
              <Link href="/check-in" className="hover:text-white">
                Guest portal
              </Link>
            </li>
            <li>
              <Link href="/settings" className="hover:text-white">
                Staff settings
              </Link>
            </li>
            <li>
              <Link href="/dashboard" className="hover:text-white">
                Staff workspace
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-5 py-5 text-[11px] leading-5 text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            Direct bookings sync with the Movietelle API. Payments remain
            simulated until a live processor is connected.
          </p>
        </div>
      </div>
    </footer>
  );
}
