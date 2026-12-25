import "@/app/v26-public.css";
import { GuestShell } from "@/components/layout/guest/guest-shell";
import { WorkspaceProviders } from "@/components/providers/workspace-providers";

export default function GuestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceProviders mode="public-catalog">
      <GuestShell>{children}</GuestShell>
    </WorkspaceProviders>
  );
}
