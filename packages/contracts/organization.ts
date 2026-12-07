export type OrganizationPolicy = {
  seoEnabled: boolean;
  aiEnabled: boolean;
  allowSharedCredentials: boolean;
  monthlyEngineLimit: number | null;
};

export type CredentialProvider = "Anthropic" | "OpenAI" | "PageSpeed" | "Search Console";

export type OrganizationSettings = {
  region: RegionalPreferences;
  policy: OrganizationPolicy;
  workspacePolicy: OrganizationPolicy;
  monthlyUsed: number;
  credentials: CredentialProvider[];
};
import type { RegionalPreferences } from "./regional";
