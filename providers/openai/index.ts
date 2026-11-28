export const openai = {
  keyName: "OPENAI_API_KEY",
  baseUrl: "https://api.openai.com",
  headers: (key: string) => ({ Authorization: "Bearer " + key }),
};
