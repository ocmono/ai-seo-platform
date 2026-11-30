import { InputError } from "@api/shared/validators/input";
import { anthropic } from "@providers/anthropic";
import { openai } from "@providers/openai";
import type { EngineSettings } from "@contracts/engines";

export async function listModels(provider: NonNullable<EngineSettings["aiProvider"]>, key: string) {
  const { baseUrl, headers } = provider === "Anthropic" ? anthropic : openai;
  const response = await fetch(`${baseUrl}/v1/models`,
    { headers: headers(key), signal: AbortSignal.timeout(10000), redirect: "error", cache: "no-store" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new InputError("Could not load models. Check the provider API key.");
  }
  const payload: { data?: { id: string }[] } = await response.json();
  return (payload.data ?? []).map(({ id }) => id)
    .filter((id) => typeof id === "string" && (provider === "Anthropic"
      ? id.startsWith("claude-")
      : /^(gpt-|o[1-9])/.test(id) && !/audio|realtime|transcribe|image|tts|search|instruct/.test(id)))
    .sort();
}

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

export async function verifyProviderKey(provider: NonNullable<EngineSettings["aiProvider"]>, key: string) {
  const { baseUrl, headers } = provider === "Anthropic" ? anthropic : openai;
  const response = await fetch(`${baseUrl}/v1/models`, { headers: headers(key), signal: AbortSignal.timeout(10000), redirect: "error", cache: "no-store" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new InputError(`${provider} rejected the API key (HTTP ${response.status}). Check the key and provider account.`);
  }
  await response.body?.cancel();
  return { error: "", message: `${provider} API key verified.` };
}
