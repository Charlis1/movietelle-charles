import "@/app/v26-public.css";
import { PublicShell } from "@/components/layout/public/public-shell";
import { WorkspaceProviders } from "@/components/providers/workspace-providers";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceProviders mode="public-catalog">
      <PublicShell>{children}</PublicShell>
    </WorkspaceProviders>
  );
}
