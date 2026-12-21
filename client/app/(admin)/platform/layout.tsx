import { WorkspaceHydrationModeProvider } from "@/components/providers/workspace-hydration-mode";

export default function PlatformAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceHydrationModeProvider mode="empty">
      {children}
    </WorkspaceHydrationModeProvider>
  );
}
