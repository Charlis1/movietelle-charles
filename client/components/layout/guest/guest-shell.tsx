import { GuestContent } from "./guest-content";
import { GuestFooter } from "./guest-footer";
import { GuestHeader } from "./guest-header";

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
      {showHeader ? <GuestHeader /> : null}
      <GuestContent>{children}</GuestContent>
      {showFooter ? <GuestFooter /> : null}
    </div>
  );
}
