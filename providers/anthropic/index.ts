export const anthropic = {
  keyName: "ANTHROPIC_API_KEY",
  baseUrl: "https://api.anthropic.com",
  headers: (key: string) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
};
