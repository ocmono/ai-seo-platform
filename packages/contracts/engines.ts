export const aiProviders = ["Anthropic", "OpenAI"] as const;
export const seoStrategies = ["mobile", "desktop"] as const;

export type EngineSettings = {
  aiProvider: typeof aiProviders[number] | null;
  aiModel: string;
  seoStrategy: typeof seoStrategies[number] | null;
};

export type EngineResult = { error: string; message?: string };

export type PageAuditInput = {
  url: string;
  strategy: typeof seoStrategies[number];
  verificationCheck?: string | null;
};

export type SeoFinding = {
  id: string;
  title: string;
  score: number;
  taskId?: string;
};

export type PageAuditResult = {
  score: number;
  findings: SeoFinding[];
  verification?: "Verified" | "Still present" | "Couldn’t verify";
};

export type SeoRecommendation = { title: string; description: string; taskId?: string };

export type EngineFailure = {
  code: "invalid_input" | "quota_exceeded" | "provider_error" | "invalid_response" | "unavailable";
  message: string;
};

export type EngineOutcome<T> =
  | { ok: true; result: T }
  | { ok: false; error: EngineFailure };

export type EngineCapabilities = {
  "seo.audit.page": { input: PageAuditInput; result: PageAuditResult };
};
