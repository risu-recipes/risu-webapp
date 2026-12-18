import { describe, expect, it } from "vitest";
import { integrationsOff } from "./features";

describe("integrationsOff", () => {
  it("counts everything as on until the instance is known", () => {
    expect(integrationsOff(null)).toEqual({ apiKeys: false, webhooks: false, mcp: false });
  });

  it("follows the switches, and MCP needs API keys too", () => {
    expect(integrationsOff({ apiEnabled: true, mcpEnabled: true, webhooksEnabled: false })).toEqual({ apiKeys: false, webhooks: true, mcp: false });
    expect(integrationsOff({ apiEnabled: false, mcpEnabled: true, webhooksEnabled: true })).toEqual({ apiKeys: true, webhooks: false, mcp: true });
    expect(integrationsOff({ apiEnabled: true, mcpEnabled: false, webhooksEnabled: true })).toEqual({ apiKeys: false, webhooks: false, mcp: true });
  });
});
