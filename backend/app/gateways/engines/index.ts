import { auditPage } from "@engines/pagespeed";
import { seoStrategies, type EngineCapabilities, type EngineFailure, type EngineOutcome, type PageAuditInput } from "@contracts/engines";

type Capability = keyof EngineCapabilities;
type EngineRegistry = {
  [K in Capability]: {
    id: string;
    validate: (input: EngineCapabilities[K]["input"]) => EngineFailure | null;
    execute: (input: EngineCapabilities[K]["input"], apiKey?: string) => Promise<EngineOutcome<EngineCapabilities[K]["result"]>>;
  };
};

const engines: EngineRegistry = {
  "seo.audit.page": { id: "pagespeed", validate: validatePageAuditInput, execute: auditPage },
};

export function validatePageAuditInput(input: PageAuditInput): EngineFailure | null {
  if (!seoStrategies.includes(input.strategy)) {
    return { code: "invalid_input", message: "Choose a mobile or desktop strategy." };
  }
  try {
    const url = new URL(input.url);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) return null;
  } catch {
    // Return a consistent input error for malformed URLs.
  }
  return { code: "invalid_input", message: "Choose a project with a public website URL." };
}

export async function runEngine<K extends Capability>(
  capability: K, input: EngineCapabilities[K]["input"], apiKey?: string,
) {
  const engine = engines[capability];
  const error = engine.validate(input);
  const outcome: EngineOutcome<EngineCapabilities[K]["result"]> = error
    ? { ok: false, error }
    : await engine.execute(input, apiKey);
  return { ...outcome, engineId: engine.id, capability };
}
