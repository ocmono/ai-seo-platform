export const marketingModules = ["seo", "content", "creative", "campaigns"] as const;
export type MarketingModule = typeof marketingModules[number];

export type WorkspaceScope = {
  clientId: string | null;
  projectId: string | null;
  packageName: string | null;
  modules: MarketingModule[];
};

export type ScopeChoices = {
  clients: { id: string; name: string }[];
  projects: { id: string; name: string; clientId: string }[];
};

export type ServicePackage = {
  id: string; name: string; modules: MarketingModule[];
  feeMinor: number; currency: string; cycle: "Monthly" | "Quarterly" | "Yearly" | "One-time";
};
export const servicePackagesEnabled = false;

