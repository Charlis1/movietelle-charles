import Link from "next/link";

export function GuestFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 py-6 text-[11px] leading-5 text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>Prototype · Information entered here stays in this browser.</p>
        <Link href="/dashboard" className="hover:text-primary">
          Staff workspace
        </Link>
      </div>
    </footer>
  );
}
