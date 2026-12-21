"use client";

import { AppDataProvider } from "@/components/providers/app-data-provider";
import { PublicHostCatalogSync } from "@/components/providers/public-host-catalog-sync";
import { OrganizationProvider } from "@/components/providers/organization-provider";
import { ToastProvider } from "@/components/ui/toast";
import { TodayProvider } from "@/hooks/use-today";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 30_000 },
          mutations: { retry: false },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <TodayProvider>
          <OrganizationProvider>
            <AppDataProvider>
              <PublicHostCatalogSync />
              {children}
            </AppDataProvider>
          </OrganizationProvider>
        </TodayProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
