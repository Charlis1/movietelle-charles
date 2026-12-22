"use client";

import { AppDataProvider } from "@/components/providers/app-data-provider";
import { PublicHostCatalogSync } from "@/components/providers/public-host-catalog-sync";
import {
  WorkspaceHydrationModeProvider,
  type WorkspaceHydrationMode,
} from "@/components/providers/workspace-hydration-mode";

/**
 * App-data providers for one route group. It must wrap both the hydration
 * mode and `AppDataProvider` so the provider reads the mode set for its
 * segment (the mode is read from context above `AppDataProvider`).
 */
export function WorkspaceProviders({
  mode = "public-catalog",
  children,
}: {
  mode?: WorkspaceHydrationMode;
  children: React.ReactNode;
}) {
  return (
    <WorkspaceHydrationModeProvider mode={mode}>
      <AppDataProvider>
        <PublicHostCatalogSync />
        {children}
      </AppDataProvider>
    </WorkspaceHydrationModeProvider>
  );
}
