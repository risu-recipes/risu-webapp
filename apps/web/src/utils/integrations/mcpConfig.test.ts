import { describe, expect, it } from "vitest";
import { claudeCodeCommand, jsonConfig, mcpUrl } from "./mcpConfig";

const url = "https://recipes.example.com/api/v1/mcp";

describe("mcpUrl", () => {
  it("appends the endpoint to the origin", () => {
    expect(mcpUrl("https://recipes.example.com")).toBe(url);
    expect(mcpUrl("https://recipes.example.com/")).toBe(url);
  });
});

describe("client snippets", () => {
  it("adds only the url in Claude Code, which logs in by itself", () => {
    expect(claudeCodeCommand(url)).toBe(`claude mcp add --transport http risu ${url}`);
  });

  it("builds JSON with the key for clients that need one", () => {
    expect(JSON.parse(jsonConfig(url, "risu_abc"))).toEqual({
      mcpServers: { risu: { type: "http", url, headers: { Authorization: "Bearer risu_abc" } } },
    });
  });
});
