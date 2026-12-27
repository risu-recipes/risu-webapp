import type { PublicInstance } from "@risu/shared/instance";

export interface IntegrationFeatures {
  apiKeys: boolean;
  webhooks: boolean;
  mcp: boolean;
}

export function integrationsOff(instance: Pick<PublicInstance, "apiEnabled" | "mcpEnabled" | "webhooksEnabled"> | null): IntegrationFeatures {
  if (!instance) return { apiKeys: false, webhooks: false, mcp: false };
  return {
    apiKeys: !instance.apiEnabled,
    webhooks: !instance.webhooksEnabled,
    mcp: !instance.mcpEnabled || !instance.apiEnabled,
  };
}
