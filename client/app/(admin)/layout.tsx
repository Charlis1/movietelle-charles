import { AdminShell } from "@/components/layout/admin/admin-shell";
import { PropertyProvider } from "@/components/providers/property-provider";
import { WorkspaceProviders } from "@/components/providers/workspace-providers";
import { getNeonAuth } from "@/lib/auth/server";
import { redirect } from "next/navigation";

// The session check must block this segment: rendering the staff workspace
// before authorization would flash protected UI (and read cookies outside a
// Suspense boundary under Cache Components).
export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = getNeonAuth();
  if (!auth) {
    redirect("/auth/sign-in");
  }

  const sessionResult = await auth.getSession().catch(() => null);
  if (!sessionResult?.data?.user) {
    redirect("/auth/sign-in");
  }

  return (
    <WorkspaceProviders mode="admin-snapshot">
      <PropertyProvider>
        <AdminShell>{children}</AdminShell>
      </PropertyProvider>
    </WorkspaceProviders>
  );
}
