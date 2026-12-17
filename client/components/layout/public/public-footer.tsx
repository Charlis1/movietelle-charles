import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import { defaultWorkspaceSettings } from "@/services/app-data/defaults";
import { FooterYear } from "./footer-year";

const linkGroups = [
  {
    title: "Explore",
    links: [
      { href: "/search", label: "Rooms" },
      { href: "/properties", label: "Properties" },
      { href: "/#why-book-direct", label: "Why book direct" },
    ],
  },
  {
    title: "Your stay",
    links: [
      { href: "/check-in", label: "Guest check-in" },
      { href: "/check-out", label: "Check-out" },
      { href: "/check-in", label: "Find my booking" },
    ],
  },
];

/** Plain text until branch pages exist; add an `href` to link them later. */
const branches = ["Pasig", "Cebu", "Las Piñas", "Tagaytay"];

const linkStyle =
  "inline-flex min-h-11 items-center bg-gradient-to-r from-primary to-primary bg-[length:0%_1px] bg-left-bottom bg-no-repeat text-[#FAF7F2]/70 transition-[color,background-size] duration-300 hover:bg-[length:100%_1px] hover:text-white sm:min-h-0";

const headingStyle = "mt-label text-[11px] text-primary";

export function PublicFooter() {
  const settings = defaultWorkspaceSettings();
  const phoneHref = `tel:${settings.supportPhone.replace(/\s+/g, "")}`;

  return (
    <footer className="mt-dark relative mt-16 overflow-hidden rounded-t-[28px]">
      {/* Rose hairline along the top edge */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent"
      />
      {/* Oversized brand mark watermark */}
      <Image
        src="/svg/movietelle-s-mark-white.svg"
        alt=""
        aria-hidden
        width={324}
        height={706}
        unoptimized
        className="pointer-events-none absolute -right-10 -bottom-24 h-[420px] w-auto opacity-[0.04] select-none"
      />

      <div className="relative mx-auto w-full max-w-7xl px-5 pt-14 pb-8 sm:px-8">
        <div className="flex flex-col gap-6 border-b border-white/10 pb-10 md:flex-row md:items-end md:justify-between">
          <div>
            <Link
              href="/"
              aria-label="MOVIETELLE home"
              className="inline-block transition-opacity hover:opacity-90"
            >
              <Image
                src="/svg/movietelle-logo-white.svg"
                alt="MOVIETELLE"
                width={1800}
                height={746}
                unoptimized
                className="h-12 w-auto"
              />
            </Link>
            <p className="mt-4 max-w-md font-heading text-xl leading-snug text-[#FAF7F2] sm:text-2xl">
              Well-kept rooms across the Philippines. Book directly and check in
              on your own.
            </p>
          </div>
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#FAF7F2] px-5 py-2.5 text-[13px] font-semibold text-[#1C1717] transition-colors hover:bg-white md:self-auto"
          >
            Book your stay
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="grid gap-10 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <p className={headingStyle}>Contact</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={phoneHref}
                  className="group inline-flex items-center gap-3 text-[#FAF7F2]/70 transition-colors hover:text-white"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary transition-colors group-hover:bg-primary/25">
                    <Phone className="size-3.5" aria-hidden />
                  </span>
                  {settings.supportPhone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="group inline-flex items-center gap-3 break-all text-[#FAF7F2]/70 transition-colors hover:text-white"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary transition-colors group-hover:bg-primary/25">
                    <Mail className="size-3.5" aria-hidden />
                  </span>
                  {settings.supportEmail}
                </a>
              </li>
            </ul>
          </div>

          {linkGroups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <p className={headingStyle}>{group.title}</p>
              <ul className="mt-3 space-y-1 text-sm sm:mt-4 sm:space-y-3">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className={linkStyle}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div>
            <p className={headingStyle}>Our branches</p>
            <ul className="mt-4 space-y-3 text-sm text-[#FAF7F2]/70">
              {branches.map((branch) => (
                <li key={branch} className="flex items-center gap-2">
                  <MapPin className="size-3.5 text-primary" aria-hidden />
                  {branch}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-white/10 pt-6 text-[11px] leading-5 text-[#FAF7F2]/55 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © <FooterYear /> Movietelle. Payments are simulated until a live
            processor is connected.
          </p>
          <Link
            href="/dashboard"
            className="self-start transition-colors hover:text-white sm:self-auto"
          >
            Staff login
          </Link>
        </div>
      </div>
    </footer>
  );
}
