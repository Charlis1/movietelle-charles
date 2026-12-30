import Link from "next/link";

const HELPFUL_LINKS = [
  { href: "/", label: "Home" },
  { href: "/properties", label: "Browse properties" },
  { href: "/auth/sign-in", label: "Host sign-in" },
  { href: "/check-in", label: "Guest check-in" },
  { href: "/become-a-host", label: "Become a host" },
] as const;

export default function NotFound() {
  return (
    <div className="min-h-screen bg-white text-neutral-900 flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-6 pt-8 pb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-neutral-900 hover:opacity-80 transition-opacity"
          aria-label="Movietelle home"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white font-semibold text-sm tracking-tight">
            M
          </span>
          <span className="text-lg font-semibold tracking-tight">
            Movietelle
          </span>
        </Link>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-6 py-12 md:py-20 flex items-center">
        <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-12 items-center">
          <div className="md:col-span-6 space-y-6">
            <h1 className="text-6xl sm:text-7xl font-bold tracking-tight text-neutral-900">
              Oops!
            </h1>
            <p className="text-xl sm:text-2xl text-neutral-700 leading-snug">
              We can&apos;t seem to find the page you&apos;re looking for.
            </p>
            <p className="text-sm font-medium text-neutral-500">
              Error code: 404
            </p>

            <div className="pt-2 space-y-2.5">
              <p className="text-sm text-neutral-600">
                Here are some helpful links instead:
              </p>
              <ul className="space-y-2">
                {HELPFUL_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-sm font-medium text-teal-700 hover:text-teal-900 hover:underline underline-offset-4 transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="md:col-span-6 flex justify-center md:justify-end">
            <svg
              viewBox="0 0 360 320"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full max-w-sm h-auto"
              role="img"
              aria-label="Lost luggage and room key illustration"
            >
              <circle cx="180" cy="168" r="118" fill="#F5F5F4" />
              <ellipse cx="180" cy="272" rx="96" ry="12" fill="#E7E5E4" />

              {/* Suitcase */}
              <rect
                x="110"
                y="112"
                width="140"
                height="148"
                rx="18"
                fill="#FFFFFF"
                stroke="#171717"
                strokeWidth="4"
              />
              <path
                d="M152 112V90C152 83.3726 157.373 78 164 78H196C202.627 78 208 83.3726 208 90V112"
                stroke="#171717"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <line
                x1="146"
                y1="112"
                x2="146"
                y2="260"
                stroke="#E5E5E5"
                strokeWidth="4"
              />
              <line
                x1="214"
                y1="112"
                x2="214"
                y2="260"
                stroke="#E5E5E5"
                strokeWidth="4"
              />

              {/* Luggage tag */}
              <rect
                x="156"
                y="156"
                width="48"
                height="30"
                rx="6"
                fill="#0F766E"
              />
              <text
                x="180"
                y="176"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="14"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                404
              </text>

              {/* Floating room key */}
              <g transform="translate(242, 76) rotate(22)">
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="#FEF3C7"
                  stroke="#171717"
                  strokeWidth="3.5"
                />
                <circle cx="18" cy="18" r="5" fill="#FFFFFF" stroke="#171717" strokeWidth="2.5" />
                <path
                  d="M32 18H64M54 18V27M62 18V24"
                  stroke="#171717"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </g>

              {/* Small compass / map pin accent */}
              <g transform="translate(64, 92)">
                <path
                  d="M22 4C13.163 4 6 11.163 6 20C6 31.2 22 44 22 44C22 44 38 31.2 38 20C38 11.163 30.837 4 22 4Z"
                  fill="#CCFBF1"
                  stroke="#0F766E"
                  strokeWidth="3"
                />
                <circle cx="22" cy="20" r="5" fill="#0F766E" />
              </g>
            </svg>
          </div>
        </div>
      </main>
    </div>
  );
}
