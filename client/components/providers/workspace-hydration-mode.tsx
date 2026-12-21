"use client";

import { createContext, useContext, type ReactNode } from "react";

export type WorkspaceHydrationMode =
  | "public-catalog"
  | "admin-snapshot"
  | "empty";

const WorkspaceHydrationModeContext =
  createContext<WorkspaceHydrationMode>("public-catalog");

export function WorkspaceHydrationModeProvider({
  mode,
  children,
}: {
  mode: WorkspaceHydrationMode;
  children: ReactNode;
}) {
  return (
    <WorkspaceHydrationModeContext.Provider value={mode}>
      {children}
    </WorkspaceHydrationModeContext.Provider>
  );
}

export function useWorkspaceHydrationMode(): WorkspaceHydrationMode {
  return useContext(WorkspaceHydrationModeContext);
}
