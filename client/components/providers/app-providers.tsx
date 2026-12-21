"use client";

import { AppDataProvider } from "@/components/providers/app-data-provider";
import { OrganizationProvider } from "@/components/providers/organization-provider";
import { ToastProvider } from "@/components/ui/toast";
import { TodayProvider } from "@/hooks/use-today";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState } from "react";

function PathnameScopedProviders({ children }: { children: React.ReactNode }) {
  return (
    <OrganizationProvider>
      <AppDataProvider>{children}</AppDataProvider>
    </OrganizationProvider>
  );
}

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
          <Suspense fallback={null}>
            <PathnameScopedProviders>{children}</PathnameScopedProviders>
          </Suspense>
        </TodayProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
