import { Brand } from "@/components/layout/brand";
import { Search } from "lucide-react";
import Link from "next/link";

export function GuestHeader() {
  return (
    <header className="border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Brand />
        <Link
          href="/check-in"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-primary"
        >
          <Search className="size-3.5" aria-hidden />
          Booking lookup
        </Link>
      </div>
    </header>
  );
}
