"use client";

import { createContext, useContext } from "react";
import type { WorkspaceData, WorkspaceSummary } from "@contracts/workspace";
import type { WorkspaceScope } from "@contracts/workspace-scope";

export const WorkspaceContext = createContext<(WorkspaceData & { active: WorkspaceSummary; scope: WorkspaceScope }) | null>(null);

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace context is missing.");
  return value;
}
