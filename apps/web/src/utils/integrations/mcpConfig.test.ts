import { describe, expect, it } from "vitest";
import { claudeCodeCommand, claudeDesktopConfig, jsonConfig, mcpUrl } from "./mcpConfig";

const url = "https://recipes.example.com/api/v1/mcp";

describe("mcpUrl", () => {
  it("appends the endpoint to the origin", () => {
    expect(mcpUrl("https://recipes.example.com")).toBe(url);
    expect(mcpUrl("https://recipes.example.com/")).toBe(url);
  });
});

describe("client snippets", () => {
  it("puts the url and key in the Claude Code command", () => {
    expect(claudeCodeCommand(url, "risu_abc")).toBe(`claude mcp add --transport http risu ${url} --header "Authorization: Bearer risu_abc"`);
  });

  it("builds JSON a client can read", () => {
    expect(JSON.parse(jsonConfig(url, "risu_abc"))).toEqual({
      mcpServers: { risu: { type: "http", url, headers: { Authorization: "Bearer risu_abc" } } },
    });
  });

  it("keeps the key of Claude Desktop in the environment, as the docs say", () => {
    const config = JSON.parse(claudeDesktopConfig(url, "risu_abc"));
    // eslint-disable-next-line no-template-curly-in-string
    expect(config.mcpServers.risu.args).toEqual(["mcp-remote", url, "--header", "Authorization:${RISU_AUTH}"]);
    expect(config.mcpServers.risu.env).toEqual({ RISU_AUTH: "Bearer risu_abc" });
  });
});
