import { AdminShell } from "@/components/layout/admin/admin-shell";
import { PropertyProvider } from "@/components/providers/property-provider";
import { WorkspaceHydrationModeProvider } from "@/components/providers/workspace-hydration-mode";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceHydrationModeProvider mode="admin-snapshot">
      <PropertyProvider>
        <AdminShell>{children}</AdminShell>
      </PropertyProvider>
    </WorkspaceHydrationModeProvider>
  );
}
