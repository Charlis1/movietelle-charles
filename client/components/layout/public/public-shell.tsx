import { Suspense } from "react";
import { PublicContent } from "./public-content";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-mt-bg text-mt-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[110] focus:rounded-[10px] focus:bg-mt-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
      >
        Skip to content
      </a>
      <Suspense fallback={null}>
        <PublicHeader reserveSpace />
      </Suspense>
      <PublicContent>{children}</PublicContent>
      <Suspense fallback={null}>
        <PublicFooter />
      </Suspense>
    </div>
  );
}
