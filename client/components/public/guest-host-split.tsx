import Link from "next/link";

export function GuestHostSplit() {
  return (
    <div className="dual-with-tray">
      <section
        className="dual-platform-split"
        aria-label="For Guests and For Hosts"
      >
        <Link href="/properties" className="platform-pane platform-pane-guests">
          <div className="platform-slide-stage">
            <div className="platform-pane-top">
              <p className="platform-kicker">For Guests</p>
              <span className="platform-morph-btn" aria-hidden="true">
                <span className="platform-morph-label">Explore stays</span>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M7 17 17 7" />
                  <path d="M7 7h10v10" />
                </svg>
              </span>
            </div>
            <div className="platform-short-body">
              <div className="platform-short-main">
                <h2 className="platform-h2">
                  Find your stay.<em>Book direct.</em>
                </h2>
                <p className="platform-desc">
                  Transparent rates and keyless arrival.
                </p>
              </div>
              <div className="platform-hover-extra">
                <ul className="platform-extra-bullets">
                  <li>
                    <strong>30% deposit</strong> — lock dates early
                  </li>
                  <li>
                    <strong>Door code</strong> — released after check-in
                    approval
                  </li>
                  <li>
                    <strong>Host contact</strong> — shown on every listing
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </Link>

        <Link
          href="/become-a-host"
          className="platform-pane platform-pane-hosts"
        >
          <div className="platform-slide-stage">
            <div className="platform-pane-top">
              <p className="platform-kicker">For Hosts</p>
              <span className="platform-morph-btn" aria-hidden="true">
                <span className="platform-morph-label">Become a host</span>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M7 17 17 7" />
                  <path d="M7 7h10v10" />
                </svg>
              </span>
            </div>
            <div className="platform-short-body">
              <div className="platform-short-main">
                <h2 className="platform-h2">
                  List your stay.<em>Host direct.</em>
                </h2>
                <p className="platform-desc">
                  Direct storefront and unified desk.
                </p>
              </div>
              <div className="platform-hover-extra">
                <ul className="platform-extra-bullets">
                  <li>
                    <strong>Live inventory</strong> — real-time nightly rates
                  </li>
                  <li>
                    <strong>Unified desk</strong> — IDs, rooms &amp; PINs synced
                  </li>
                  <li>
                    <strong>Direct bookings</strong> — guests book on your
                    storefront
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </Link>
      </section>
    </div>
  );
}
