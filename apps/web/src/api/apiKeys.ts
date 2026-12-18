import type { ApiKey, ApiKeyInput, CreatedApiKey } from "@risu/shared/apiKey";
import { request } from "./client";

export async function listApiKeys(): Promise<ApiKey[]> {
  return (await request<{ keys: ApiKey[] }>("/api-keys")).keys;
}

/** The answer holds the secret, which is never shown again */
export function createApiKey(input: ApiKeyInput): Promise<CreatedApiKey> {
  return request("/api-keys", { method: "POST", body: input });
}

export function revokeApiKey(id: string): Promise<void> {
  return request(`/api-keys/${encodeURIComponent(id)}`, { method: "DELETE" });
}
