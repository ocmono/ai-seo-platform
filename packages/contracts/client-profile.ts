export const knowledgeFields = {
  business: "Company information",
  products: "Products and services",
  audience: "Target audience",
  competitors: "Competitors",
  brand: "Brand guidelines",
  objectives: "Marketing objectives",
} as const;

export type ClientKnowledge = Partial<Record<keyof typeof knowledgeFields, string>>;
export type ClientContact = { id: string; name: string; email: string; phone: string; title: string };
