import { createHash } from "node:crypto";
import { describe, expect, it } from "bun:test";
import { isAllowedRedirectUri, redirectMatches, redirectTargetOf } from "./clients";
import { wwwAuthenticate } from "./metadata";
import { verifiesChallenge } from "./tokens";

describe("isAllowedRedirectUri", () => {
  it("takes https anywhere and http only to this machine", () => {
    expect(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isAllowedRedirectUri("http://localhost:6274/oauth/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://127.0.0.1:33418/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://[::1]:9/cb")).toBe(true);
    expect(isAllowedRedirectUri("http://192.168.1.4/cb")).toBe(false);
    expect(isAllowedRedirectUri("http://localhost.evil.example/cb")).toBe(false);
  });

  it("takes an app's own scheme (RFC 8252 7.1): named after a domain, or of a known MCP client", () => {
    for (const uri of ["cursor://anysphere.cursor-mcp/oauth/callback", "vscode://vscode.github-authentication/did-authenticate", "vscode-insiders://x/cb", "windsurf://codeium.windsurf/cb", "com.example.app:/oauth2redirect"]) {
      expect(isAllowedRedirectUri(uri), uri).toBe(true);
    }
  });

  it("refuses other schemes without a dot, which are often system handlers", () => {
    for (const uri of ["intent://x/y", "ms-msdt://x", "chrome-extension://abc/p.html", "steam://run/1", "myapp://host/cb"]) {
      expect(isAllowedRedirectUri(uri), uri).toBe(false);
    }
  });

  it("refuses schemes a browser runs or reads, fragments and credentials", () => {
    for (const uri of ["javascript:alert(1)", "javascript://x/%0aalert(1)", "data:text/html,hi", "file:///etc/passwd", "blob:https://a.example/x", "vbscript:x", "about:blank", "myapp:/cb", "https://app.example/cb#", "https://a:b@app.example/cb", "/relative", ""]) {
      expect(isAllowedRedirectUri(uri), uri).toBe(false);
    }
  });
});

describe("redirectMatches", () => {
  it("matches exactly, but lets loopback addresses change port and loopback host", () => {
    expect(redirectMatches("https://claude.ai/cb", "https://claude.ai/cb")).toBe(true);
    expect(redirectMatches("https://claude.ai/cb", "https://claude.ai:8443/cb")).toBe(false);
    expect(redirectMatches("http://127.0.0.1:3118/callback", "http://localhost:51234/callback")).toBe(true);
    expect(redirectMatches("http://localhost/callback", "http://[::1]:9/callback")).toBe(true);
    expect(redirectMatches("http://127.0.0.1:3118/callback", "http://127.0.0.1:3118/other")).toBe(false);
    expect(redirectMatches("http://127.0.0.1:3118/callback", "http://evil.example:3118/callback")).toBe(false);
    expect(redirectMatches("http://127.0.0.1/callback", "not a url")).toBe(false);
  });
});

describe("redirectTargetOf", () => {
  it("names the host, or the app's scheme", () => {
    expect(redirectTargetOf("https://claude.ai/api/mcp/auth_callback")).toBe("claude.ai");
    expect(redirectTargetOf("http://127.0.0.1:3118/callback")).toBe("127.0.0.1:3118");
    expect(redirectTargetOf("cursor://anysphere.cursor-mcp/oauth/callback")).toBe("cursor://anysphere.cursor-mcp");
    expect(redirectTargetOf("com.example.app:/oauth")).toBe("com.example.app:");
  });
});

describe("verifiesChallenge", () => {
  const verifier = "x".repeat(43);
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  it("checks the S256 challenge", () => {
    expect(verifiesChallenge(verifier, challenge)).toBe(true);
    expect(verifiesChallenge("y".repeat(43), challenge)).toBe(false);
  });

  it("refuses verifiers that are too short, too long or have other characters", () => {
    expect(verifiesChallenge(undefined, challenge)).toBe(false);
    expect(verifiesChallenge("x".repeat(42), createHash("sha256").update("x".repeat(42)).digest("base64url"))).toBe(false);
    expect(verifiesChallenge("x".repeat(129), createHash("sha256").update("x".repeat(129)).digest("base64url"))).toBe(false);
    const spaced = `${"x".repeat(42)} `;
    expect(verifiesChallenge(spaced, createHash("sha256").update(spaced).digest("base64url"))).toBe(false);
  });
});

describe("wwwAuthenticate", () => {
  it("points to the resource metadata", () => {
    const config = { server: { public_url: "https://recipes.example.com/" } } as never;
    expect(wwwAuthenticate(config)).toBe(`Bearer resource_metadata="https://recipes.example.com/.well-known/oauth-protected-resource/api/v1/mcp"`);
    expect(wwwAuthenticate(config, "invalid_token")).toContain(`, error="invalid_token"`);
  });
});
