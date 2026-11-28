import { InputError } from "@api/shared/validators/input";
import { anthropic } from "@providers/anthropic";
import { openai } from "@providers/openai";
import type { EngineSettings } from "@contracts/engines";

export async function verifyModel(provider: NonNullable<EngineSettings["aiProvider"]>, model: string, key: string) {
  const { baseUrl, headers } = provider === "Anthropic" ? anthropic : openai;
  const response = await fetch(`${baseUrl}/v1/models/${encodeURIComponent(model)}`,
    { headers: headers(key), signal: AbortSignal.timeout(10000), redirect: "error", cache: "no-store" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new InputError(`The provider could not verify this model (HTTP ${response.status}). Check the API key and model ID.`);
  }
  await response.body?.cancel();
  return { error: "", message: `${provider} verified access to ${model}.` };
}
