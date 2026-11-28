export const aiProviders = ["Anthropic", "OpenAI"] as const;
export const seoStrategies = ["mobile", "desktop"] as const;

export type EngineSettings = {
  aiProvider: typeof aiProviders[number] | null;
  aiModel: string;
  seoStrategy: typeof seoStrategies[number] | null;
};

export type EngineResult = { error: string; message?: string };
