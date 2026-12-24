import type { PublicInstance } from "@risu/shared/instance";

export interface IntegrationFeatures {
  apiKeys: boolean;
  webhooks: boolean;
  mcp: boolean;
}

/** Which settings pages the server config switched off; MCP also needs API keys. Everything counts as on until the instance is known. */
export function integrationsOff(instance: Pick<PublicInstance, "apiEnabled" | "mcpEnabled" | "webhooksEnabled"> | null): IntegrationFeatures {
  if (!instance) return { apiKeys: false, webhooks: false, mcp: false };
  return {
    apiKeys: !instance.apiEnabled,
    webhooks: !instance.webhooksEnabled,
    mcp: !instance.mcpEnabled || !instance.apiEnabled,
  };
}
