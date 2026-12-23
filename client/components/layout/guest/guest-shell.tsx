import { Suspense } from "react";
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
    <div className="flex min-h-screen flex-col bg-mt-bg text-mt-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[110] focus:rounded-[10px] focus:bg-mt-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
      >
        Skip to content
      </a>
      {showHeader ? (
        <Suspense fallback={null}>
          <PublicHeader reserveSpace />
        </Suspense>
      ) : null}
      <GuestContent>{children}</GuestContent>
      {showFooter ? (
        <Suspense fallback={null}>
          <PublicFooter />
        </Suspense>
      ) : null}
    </div>
  );
}
