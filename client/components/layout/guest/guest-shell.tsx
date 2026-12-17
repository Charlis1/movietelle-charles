import { PublicFooter } from "../public/public-footer";
import { PublicHeader } from "../public/public-header";
import { GuestContent } from "./guest-content";

export function GuestShell({
  children,
  showHeader = true,
  showFooter = true,
}: {
  children: React.ReactNode;
  showHeader?: boolean;
  showFooter?: boolean;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-60 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
      >
        Skip to content
      </a>
      {showHeader ? <PublicHeader /> : null}
      {/* PublicHeader is fixed/floating, so reserve its height above content */}
      <GuestContent className={showHeader ? "pt-14" : undefined}>
        {children}
      </GuestContent>
      {showFooter ? <PublicFooter /> : null}
    </div>
  );
}
