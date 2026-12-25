import type { PublicInstance } from "@risu/shared/instance";

/** What a typical instance tells visitors; tests override what they look at */
export function testInstance(overrides: Partial<PublicInstance> = {}): PublicInstance {
  return {
    instanceName: "Kitchen",
    defaultLanguage: "en",
    registration: "open",
    publicContent: true,
    needsSetup: false,
    passwordLogin: true,
    emailEnabled: true,
    apiEnabled: true,
    mcpEnabled: true,
    webhooksEnabled: true,
    communitiesEnabled: true,
    publicUrl: "https://recipes.example.com",
    oidcProviders: [],
    version: "1.0.0",
    build: "1.0.0+0123456789ab",
    ...overrides,
  };
}
