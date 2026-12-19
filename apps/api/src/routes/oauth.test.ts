import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { TestUser } from "../test/mcpHelpers";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { apiKeys, oauthClients, oauthGrants, oauthRequests, oauthRetiredRefreshTokens } from "../db/schema";
import { isPasswordLocked, passwordLockout, recordPasswordFailure } from "../lib/auth/passwordLockout";
import { rateLimits } from "../lib/auth/rateLimits";
import { hashToken } from "../lib/invites/invites";
import { unusedClientMs } from "../lib/oauth/clients";
import { refreshGraceMs } from "../lib/oauth/tokens";
import { createTestUser, jsonOf, request, testOrigin, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

function start(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext(env);
  app = createApp(test.ctx);
}

beforeEach(() => start());

afterEach(() => {
  test.cleanup();
});

const redirectUri = "http://127.0.0.1:33418/callback";
const verifier = "a-very-long-code-verifier-that-is-at-least-43-characters-long";
const challenge = createHash("sha256").update(verifier).digest("base64url");
const mcpHeaders = { accept: "application/json, text/event-stream" };
const defaultScopes: ApiKeyScope[] = ["recipes:read", "recipes:write", "meal_plan:read", "shopping_list:read", "shopping_list:write"];

/** A form post, as OAuth clients send to the token endpoint */
function form(path: string, fields: Record<string, string>, headers: Record<string, string> = {}) {
  return app.request(path, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(fields).toString() });
}

async function register(body: Record<string, unknown> = {}, peerIp?: string) {
  return request(app, "/oauth/register", { body: { client_name: "Claude", redirect_uris: [redirectUri], ...body }, peerIp });
}

async function registerClient(): Promise<string> {
  const response = await register();
  expect(response.status).toBe(201);
  return (await jsonOf(response)).client_id;
}

function authorizeUrl(clientId: string, overrides: Record<string, string | undefined> = {}): string {
  const params: Record<string, string | undefined> = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "xyz",
    resource: `${testOrigin}/api/v1/mcp`,
    ...overrides,
  };
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== undefined));
  return `/oauth/authorize?${query}`;
}

/** Starts an authorization and returns the request id from the consent page address */
async function startRequest(clientId: string): Promise<string> {
  const response = await app.request(authorizeUrl(clientId));
  expect(response.status).toBe(302);
  const location = response.headers.get("location")!;
  expect(location).toStartWith("/connect?request=");
  return new URL(location, testOrigin).searchParams.get("request")!;
}

const consentPost = (requestId: string, user: TestUser, body: unknown = { scopes: defaultScopes, days: 365 }, headers?: Record<string, string>) =>
  request(app, `/api/v1/oauth/requests/${requestId}/consent`, { body, cookie: user.cookie, headers });

/** Registers, authorizes and consents; returns the code from the redirect */
async function codeFor(user: TestUser, scopes: ApiKeyScope[] = defaultScopes, days = 365) {
  const clientId = await registerClient();
  const requestId = await startRequest(clientId);
  const response = await consentPost(requestId, user, { scopes, days });
  expect(response.status).toBe(200);
  const redirect = new URL((await jsonOf(response)).redirectTo);
  return { clientId, requestId, code: redirect.searchParams.get("code")!, redirect };
}

const exchange = (clientId: string, code: string, overrides: Record<string, string> = {}) =>
  form("/oauth/token", { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: redirectUri, code_verifier: verifier, ...overrides });

/** The whole flow: tokens for a fresh connection of `user` */
async function connect(user: TestUser, scopes: ApiKeyScope[] = defaultScopes, days = 365) {
  const { clientId, code } = await codeFor(user, scopes, days);
  const response = await exchange(clientId, code);
  expect(response.status).toBe(200);
  const tokens = await jsonOf(response);
  return { clientId, accessToken: tokens.access_token as string, refreshToken: tokens.refresh_token as string, tokens };
}

let nextId = 1;
const mcp = (token: string | undefined, method: string, params?: unknown) =>
  request(app, "/api/v1/mcp", { body: { jsonrpc: "2.0", id: nextId++, method, params }, headers: { ...mcpHeaders, ...(token ? { authorization: `Bearer ${token}` } : {}) } });

async function callTool(token: string, name: string, args: Record<string, unknown> = {}) {
  const response = await mcp(token, "tools/call", { name, arguments: args });
  expect(response.status).toBe(200);
  return (await jsonOf(response)).result as { isError?: boolean; content: { text: string }[] };
}

const bearer = (token: string, path: string, options: { method?: string; body?: unknown } = {}) => request(app, path, { ...options, headers: { authorization: `Bearer ${token}` } });

/** Whether a token is taken at the MCP endpoint, the one place access tokens work */
const works = async (token: string) => (await mcp(token, "tools/list")).status === 200;

const refresh = (clientId: string, refreshToken: string, extra: Record<string, string> = {}) =>
  form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, ...extra });

describe("metadata", () => {
  it("describes the authorization server and the MCP endpoint as a protected resource", async () => {
    const server = await jsonOf(await app.request("/.well-known/oauth-authorization-server"));
    expect(server).toMatchObject({
      issuer: testOrigin,
      authorization_endpoint: `${testOrigin}/oauth/authorize`,
      token_endpoint: `${testOrigin}/oauth/token`,
      registration_endpoint: `${testOrigin}/oauth/register`,
      code_challenge_methods_supported: ["S256"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
    });
    for (const path of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/api/v1/mcp"]) {
      const resource = await jsonOf(await app.request(path));
      expect(resource).toMatchObject({ resource: `${testOrigin}/api/v1/mcp`, authorization_servers: [testOrigin] });
    }
  });

  it("can be read from a browser on another origin", async () => {
    const response = await app.request("/.well-known/oauth-authorization-server", { headers: { origin: "https://inspector.example" } });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("tells MCP clients where to log in on every 401", async () => {
    const missing = await mcp(undefined, "tools/list");
    expect(missing.status).toBe(401);
    expect(missing.headers.get("www-authenticate")).toBe(`Bearer resource_metadata="${testOrigin}/.well-known/oauth-protected-resource/api/v1/mcp"`);
    const invalid = await mcp("risu_at_nope", "tools/list");
    expect(invalid.status).toBe(401);
    expect(invalid.headers.get("www-authenticate")).toContain(`error="invalid_token"`);
  });
});

describe("dynamic client registration", () => {
  it("registers a public client and logs it", async () => {
    const response = await register({ token_endpoint_auth_method: "client_secret_post" });
    expect(response.status).toBe(201);
    const body = await jsonOf(response);
    expect(body).toMatchObject({ client_name: "Claude", redirect_uris: [redirectUri], token_endpoint_auth_method: "none" });
    expect(body.client_secret).toBeUndefined();
    expect(test.logs.some((entry) => entry.message === "An MCP client registered" && entry.fields.clientId === body.client_id)).toBe(true);
  });

  it("only takes https redirects, http to this machine or an app's own scheme, without a fragment", async () => {
    for (const uri of ["http://evil.example/cb", "https://app.example/cb#x", "intent://x/y", "javascript:alert(1)", "data:text/html,x", "not a url", "https://user:pw@app.example/cb", `https://app.example/${"x".repeat(2000)}`]) {
      const response = await register({ redirect_uris: [uri] });
      expect(response.status, uri.slice(0, 40)).toBe(400);
      expect((await jsonOf(response)).error).toMatch(/invalid_redirect_uri|invalid_client_metadata/);
    }
    for (const uri of ["https://claude.ai/api/mcp/auth_callback", "http://localhost:8080/cb", "http://[::1]:9/cb", "cursor://anysphere.cursor-mcp/oauth/callback", "com.example.app:/oauth"]) {
      expect((await register({ redirect_uris: [uri] })).status, uri).toBe(201);
    }
  });

  it("keeps the name the app sent without control, format or zero-width characters", async () => {
    const named = async (client_name: string) => (await jsonOf(await register({ client_name }))).client_name;
    expect(await named("Claude\u202E\u200B")).toBe("Claude");
    expect(await named("Cla\u0000ude  \n Code")).toBe("Claude Code");
    expect(await named("\u2066\u200F")).toBe("127.0.0.1:33418");
  });

  it("refuses grant types it does not support", async () => {
    const response = await register({ grant_types: ["client_credentials"] });
    expect(response.status).toBe(400);
    expect((await jsonOf(response)).error).toBe("invalid_client_metadata");
  });

  it("is rate limited per client address", async () => {
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    for (let i = 0; i < 20; i++) {
      expect((await register({}, "203.0.113.5")).status).toBe(201);
    }
    const limited = await register({}, "203.0.113.5");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect((await register({}, "203.0.113.6")).status).toBe(201);
  });

  it("deletes clients that never connected after a day, but keeps connected ones", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId: connected } = await connect(alice);
    const unused = await registerClient();
    const old = new Date(Date.now() - unusedClientMs - 1000);
    test.ctx.db.update(oauthClients).set({ createdAt: old }).run();
    await registerClient();
    const ids = test.ctx.db.select({ id: oauthClients.id }).from(oauthClients).all().map((row) => row.id);
    expect(ids).toContain(connected);
    expect(ids).not.toContain(unused);
  });

  it("keeps a client that was disconnected, so the app can connect again with its client id", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId } = await connect(alice);
    const [connected] = (await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps;
    await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "DELETE", cookie: alice.cookie });
    test.ctx.db.update(oauthClients).set({ createdAt: new Date(Date.now() - 2 * unusedClientMs) }).run();
    await registerClient();
    expect(await startRequest(clientId)).toBeTruthy();
  });
});

describe("authorize", () => {
  it("sends the browser on to the consent page", async () => {
    const clientId = await registerClient();
    const requestId = await startRequest(clientId);
    const info = await request(app, `/api/v1/oauth/requests/${requestId}`);
    expect(await jsonOf(info)).toEqual({ clientName: "Claude", redirectHost: "127.0.0.1:33418" });
  });

  it("never redirects to an unknown client or an unregistered redirect URI", async () => {
    const clientId = await registerClient();
    const unknown = await app.request(authorizeUrl("nope"));
    expect(unknown.headers.get("location")).toBe("/connect/error?reason=invalid_client");
    for (const uri of ["https://evil.example/cb", "http://127.0.0.1:33418/callback/other", undefined]) {
      const response = await app.request(authorizeUrl(clientId, { redirect_uri: uri }));
      expect(response.headers.get("location"), String(uri)).toBe("/connect/error?reason=invalid_redirect");
    }
  });

  it("needs PKCE with S256, response_type=code and a short state, and explains on its own page", async () => {
    const clientId = await registerClient();
    for (const overrides of [
      { code_challenge: undefined },
      { code_challenge_method: "plain" },
      { code_challenge_method: undefined },
      { code_challenge: "short" },
      { response_type: "token" },
      { state: "s".repeat(1025) },
    ]) {
      const response = await app.request(authorizeUrl(clientId, overrides));
      expect(response.headers.get("location"), JSON.stringify(overrides).slice(0, 60)).toBe("/connect/error?reason=invalid_request");
    }
    expect(test.ctx.db.select().from(oauthRequests).all()).toEqual([]);
  });

  it("says when the app was given another address for this server than the configured one", async () => {
    const clientId = await registerClient();
    for (const resource of ["https://other.example/api/v1/mcp", "http://192.168.1.4:3000/api/v1/mcp"]) {
      const response = await app.request(authorizeUrl(clientId, { resource }));
      expect(response.headers.get("location"), resource).toBe("/connect/error?reason=invalid_resource");
    }
    expect((await app.request(authorizeUrl(clientId, { resource: `${testOrigin}/api/v1/mcp/` }))).headers.get("location")).toMatch(/^\/connect\?request=/);
  });

  it("is no open redirector: a bad request never sends the browser to a registered https address", async () => {
    const response = await register({ redirect_uris: ["https://evil.example/phish"] });
    const clientId = (await jsonOf(response)).client_id;
    const answer = await app.request(authorizeUrl(clientId, { redirect_uri: "https://evil.example/phish", response_type: "nope" }));
    expect(answer.headers.get("location")).toBe("/connect/error?reason=invalid_request");
  });

  it("takes a loopback redirect on another port or loopback host, matching scheme and path", async () => {
    const clientId = await registerClient();
    for (const uri of ["http://127.0.0.1:40000/callback", "http://localhost:3118/callback", "http://[::1]/callback"]) {
      const response = await app.request(authorizeUrl(clientId, { redirect_uri: uri }));
      expect(response.headers.get("location"), uri).toStartWith("/connect?request=");
    }
    for (const uri of ["http://127.0.0.1:40000/other", "https://127.0.0.1:33418/callback", "http://127.0.0.1:40000/callback?x=1"]) {
      const response = await app.request(authorizeUrl(clientId, { redirect_uri: uri }));
      expect(response.headers.get("location"), uri).toBe("/connect/error?reason=invalid_redirect");
    }
  });

  it("sends the code to the loopback port the request used", async () => {
    const alice = await createTestUser(test.ctx);
    const clientId = await registerClient();
    const other = "http://localhost:40000/callback";
    const location = (await app.request(authorizeUrl(clientId, { redirect_uri: other }))).headers.get("location")!;
    const requestId = new URL(location, testOrigin).searchParams.get("request")!;
    expect((await jsonOf(await request(app, `/api/v1/oauth/requests/${requestId}`))).redirectHost).toBe("localhost:40000");
    const redirectTo = new URL((await jsonOf(await consentPost(requestId, alice))).redirectTo);
    expect(redirectTo.origin + redirectTo.pathname).toBe(other);
    const code = redirectTo.searchParams.get("code")!;
    expect((await exchange(clientId, code, { redirect_uri: redirectUri })).status).toBe(400);
  });

  it("names an app's own scheme as where the browser goes back to", async () => {
    const clientId = (await jsonOf(await register({ redirect_uris: ["cursor://anysphere.cursor-mcp/oauth/callback"] }))).client_id;
    const location = (await app.request(authorizeUrl(clientId, { redirect_uri: "cursor://anysphere.cursor-mcp/oauth/callback" }))).headers.get("location")!;
    const requestId = new URL(location, testOrigin).searchParams.get("request")!;
    expect((await jsonOf(await request(app, `/api/v1/oauth/requests/${requestId}`))).redirectHost).toBe("cursor://anysphere.cursor-mcp");
  });

  it("is rate limited per client address", async () => {
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const clientId = await registerClient();
    const authorize = () => app.request(authorizeUrl(clientId), {}, { peerIp: "203.0.113.20" });
    for (let i = 0; i < 30; i++) {
      expect((await authorize()).status).toBe(302);
    }
    expect((await authorize()).status).toBe(429);
  });

  it("answers 404 for a request that expired", async () => {
    const requestId = await startRequest(await registerClient());
    test.ctx.db.update(oauthRequests).set({ expiresAt: new Date(Date.now() - 1000) }).run();
    expect((await request(app, `/api/v1/oauth/requests/${requestId}`)).status).toBe(404);
    expect((await request(app, "/api/v1/oauth/requests/unknown")).status).toBe(404);
  });
});

describe("consent", () => {
  it("needs a signed-in user", async () => {
    const requestId = await startRequest(await registerClient());
    const response = await request(app, `/api/v1/oauth/requests/${requestId}/consent`, { body: { scopes: defaultScopes, days: 30 } });
    expect(response.status).toBe(401);
  });

  it("refuses a post from another site (CSRF)", async () => {
    const alice = await createTestUser(test.ctx);
    const requestId = await startRequest(await registerClient());
    expect((await consentPost(requestId, alice, undefined, { origin: "https://evil.example" })).status).toBe(403);
    expect((await request(app, `/api/v1/oauth/requests/${requestId}/deny`, { body: {}, headers: { origin: "https://evil.example" } })).status).toBe(403);
  });

  it("still takes an older API key whose random part starts like an access token, everywhere", async () => {
    const alice = await createTestUser(test.ctx);
    const secret = `risu_at_${"k".repeat(43)}`;
    test.ctx.db.insert(apiKeys).values({ userId: alice.id, name: "Old", prefix: secret.slice(0, 13), keyHash: hashToken(secret), scopes: ["recipes:read"], expiresAt: null }).run();
    expect((await bearer(secret, "/api/v1/recipes")).status).toBe(200);
    expect(await works(secret)).toBe(true);
  });

  it("is refused to API keys", async () => {
    const alice = await createTestUser(test.ctx);
    const key = await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "k", scopes: ["recipes:read"] }, cookie: alice.cookie }));
    expect((await bearer(key.secret, "/api/v1/oauth/grants")).status).toBe(403);
  });

  it("sends the code back with the state and the issuer, once", async () => {
    const alice = await createTestUser(test.ctx);
    const { redirect, requestId } = await codeFor(alice);
    expect(redirect.origin + redirect.pathname).toBe(redirectUri);
    expect(redirect.searchParams.get("state")).toBe("xyz");
    expect(redirect.searchParams.get("iss")).toBe(testOrigin);
    expect((await consentPost(requestId, alice)).status).toBe(404);
    expect(test.logs.some((entry) => entry.message === "MCP access allowed" && entry.fields.userId === alice.id)).toBe(true);
  });

  it("only lets admins allow admin scopes, and those need an end", async () => {
    const admin = await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    const clientId = await registerClient();
    expect((await consentPost(await startRequest(clientId), alice, { scopes: ["admin:read"], days: 30 })).status).toBe(403);
    expect((await consentPost(await startRequest(clientId), admin, { scopes: ["admin:read"], days: 0 })).status).toBe(400);
    expect((await consentPost(await startRequest(clientId), admin, { scopes: ["admin:read"], days: 30 })).status).toBe(200);
  });

  it("cancels with access_denied, signed out too", async () => {
    const requestId = await startRequest(await registerClient());
    const response = await request(app, `/api/v1/oauth/requests/${requestId}/deny`, { body: {} });
    const redirect = new URL((await jsonOf(response)).redirectTo);
    expect(redirect.searchParams.get("error")).toBe("access_denied");
    expect(redirect.searchParams.get("state")).toBe("xyz");
    expect((await request(app, `/api/v1/oauth/requests/${requestId}`)).status).toBe(404);
    expect(test.logs.some((entry) => entry.message === "MCP access denied")).toBe(true);
  });
});

describe("token endpoint", () => {
  it("exchanges the code for tokens that act as the user with the scopes allowed", async () => {
    const alice = await createTestUser(test.ctx);
    const { tokens, accessToken } = await connect(alice);
    expect(tokens).toMatchObject({ token_type: "Bearer", expires_in: 3600, scope: defaultScopes.join(" ") });
    expect(tokens.access_token).toStartWith("risu_at_");
    expect(tokens.refresh_token).toStartWith("risu_rt_");
    const created = await callTool(accessToken, "create_recipe", { title: "Bread", language: "en", amountsTo: { amount: 1, unit: "servings" }, ingredientCategories: [], stepCategories: [] });
    expect(created.isError).toBeFalsy();
  });

  it("refuses the MCP tools of areas that were not allowed", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice, ["recipes:read"]);
    const tool = await callTool(accessToken, "get_household");
    expect(tool.isError).toBe(true);
    expect(tool.content[0].text).toContain("household:read");
    expect((await callTool(accessToken, "create_recipe", { title: "x", language: "en", amountsTo: { amount: 1, unit: "servings" }, ingredientCategories: [], stepCategories: [] })).isError).toBe(true);
  });

  it("only works at the MCP endpoint it was issued for, not on the REST API or the live stream", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice);
    for (const path of ["/api/v1/recipes", "/api/v1/api-keys", "/api/v1/live", "/api/v1/mcpx"]) {
      const response = await bearer(accessToken, path);
      expect(response.status, path).toBe(401);
    }
    expect((await jsonOf(await bearer(accessToken, "/api/v1/recipes"))).message).toContain("MCP endpoint");
  });

  it("refuses a wrong code verifier, and the code is gone afterwards", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    const wrong = await exchange(clientId, code, { code_verifier: "b".repeat(43) });
    expect(wrong.status).toBe(400);
    expect((await jsonOf(wrong)).error).toBe("invalid_grant");
    expect((await exchange(clientId, code)).status).toBe(400);
  });

  it("refuses a missing verifier", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    const response = await form("/oauth/token", { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: redirectUri });
    expect((await jsonOf(response)).error).toBe("invalid_grant");
  });

  it("refuses another redirect URI or client than the code was made for", async () => {
    const alice = await createTestUser(test.ctx);
    const first = await codeFor(alice);
    expect((await jsonOf(await exchange(first.clientId, first.code, { redirect_uri: "http://127.0.0.1:1/other" }))).error).toBe("invalid_grant");
    const second = await codeFor(alice);
    expect((await jsonOf(await exchange(await registerClient(), second.code))).error).toBe("invalid_grant");
  });

  it("refuses an expired code", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    test.ctx.db.update(oauthRequests).set({ expiresAt: new Date(Date.now() - 1000) }).run();
    expect((await jsonOf(await exchange(clientId, code))).error).toBe("invalid_grant");
  });

  it("refuses a code that was used, and ends the connection it made (someone else has the code)", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    const first = await jsonOf(await exchange(clientId, code));
    expect(await works(first.access_token)).toBe(true);
    expect((await jsonOf(await exchange(clientId, code))).error).toBe("invalid_grant");
    expect(await works(first.access_token)).toBe(false);
    expect(test.ctx.db.select().from(oauthGrants).all()).toEqual([]);
    expect(test.logs.find((entry) => entry.message === "An MCP authorization code was used twice")?.level).toBe("warn");
    expect(test.logs.some((entry) => entry.message === "MCP access revoked" && entry.fields.reason === "code reused")).toBe(true);
  });

  it("ends nothing when a code that failed comes back", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice);
    const { clientId, code } = await codeFor(alice);
    expect((await exchange(clientId, code, { code_verifier: "b".repeat(43) })).status).toBe(400);
    expect((await exchange(clientId, code)).status).toBe(400);
    expect(await works(accessToken)).toBe(true);
  });

  it("refuses a Basic header that cannot be read", async () => {
    const response = await form("/oauth/token", { grant_type: "authorization_code", code: "x", redirect_uri: redirectUri, code_verifier: verifier }, { authorization: "Basic %%%" });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe("Basic realm=\"oauth\"");
    expect((await jsonOf(response)).error).toBe("invalid_client");
  });

  it("takes a JSON body too", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    const response = await request(app, "/oauth/token", { body: { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: redirectUri, code_verifier: verifier } });
    expect(response.status).toBe(200);
  });

  it("refuses bodies over 64 KB", async () => {
    const response = await form("/oauth/token", { grant_type: "refresh_token", refresh_token: "x".repeat(70_000), client_id: "y" });
    expect(response.status).toBe(413);
    expect((await jsonOf(response)).error).toBe("invalid_request");
  });

  it("takes the client id as HTTP Basic user too", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    const response = await form("/oauth/token", { grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier }, { authorization: `Basic ${btoa(`${clientId}:`)}` });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses other grant types", async () => {
    expect((await jsonOf(await form("/oauth/token", { grant_type: "password" }))).error).toBe("unsupported_grant_type");
  });

  it("rotates refresh tokens: the old access token stops working at once", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, accessToken, refreshToken } = await connect(alice);
    const response = await refresh(clientId, refreshToken);
    expect(response.status).toBe(200);
    const next = await jsonOf(response);
    expect(next.refresh_token).not.toBe(refreshToken);
    expect(await works(next.access_token)).toBe(true);
    expect(await works(accessToken)).toBe(false);
    expect(JSON.stringify(test.logs)).not.toContain(refreshToken);
    expect(JSON.stringify(test.logs)).not.toContain(next.access_token);
  });

  it("gives two refreshes with the same token at once the same pair", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, refreshToken } = await connect(alice);
    const [a, b] = await Promise.all([refresh(clientId, refreshToken), refresh(clientId, refreshToken)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const [first, second] = [await jsonOf(a), await jsonOf(b)];
    expect(second.access_token).toBe(first.access_token);
    expect(second.refresh_token).toBe(first.refresh_token);
    expect(await works(first.access_token)).toBe(true);
    expect((await refresh(clientId, first.refresh_token)).status).toBe(200);
  });

  it("ends the connection when a replaced refresh token comes back after the grace (it leaked)", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, refreshToken } = await connect(alice);
    const next = await jsonOf(await refresh(clientId, refreshToken));
    test.ctx.db.update(oauthRetiredRefreshTokens).set({ retiredAt: new Date(Date.now() - refreshGraceMs - 1000) }).run();
    expect((await jsonOf(await refresh(clientId, refreshToken))).error).toBe("invalid_grant");
    expect(test.ctx.db.select().from(oauthGrants).all()).toEqual([]);
    expect(test.ctx.db.select().from(oauthRetiredRefreshTokens).all()).toEqual([]);
    expect(await works(next.access_token)).toBe(false);
    expect(test.logs.find((entry) => entry.message === "Refused an MCP refresh token" && entry.fields.reason === "reused after it was replaced")?.level).toBe("warn");
    expect(test.logs.some((entry) => entry.message === "MCP access revoked" && entry.fields.reason === "refresh token reused")).toBe(true);
  });

  it("ends the connection when the victim's token comes back after an attacker refreshed twice with it", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, refreshToken } = await connect(alice);
    const second = await jsonOf(await refresh(clientId, refreshToken));
    const third = await jsonOf(await refresh(clientId, second.refresh_token));
    test.ctx.db.update(oauthRetiredRefreshTokens).set({ retiredAt: new Date(Date.now() - 2 * 60 * 1000) }).run();
    expect((await jsonOf(await refresh(clientId, refreshToken))).error).toBe("invalid_grant");
    expect(test.ctx.db.select().from(oauthGrants).all()).toEqual([]);
    expect(await works(third.access_token)).toBe(false);
    expect(test.logs.find((entry) => entry.message === "Refused an MCP refresh token" && entry.fields.reason === "reused after it was replaced")?.level).toBe("warn");
  });

  it("ends the connection when a token replaced two refreshes ago comes back, even within the grace", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, refreshToken } = await connect(alice);
    const second = await jsonOf(await refresh(clientId, refreshToken));
    const third = await jsonOf(await refresh(clientId, second.refresh_token));
    expect((await jsonOf(await refresh(clientId, refreshToken))).error).toBe("invalid_grant");
    expect(await works(third.access_token)).toBe(false);
  });

  it("forgets the replaced tokens when the app connects again", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, refreshToken } = await connect(alice);
    await refresh(clientId, refreshToken);
    expect(test.ctx.db.select().from(oauthRetiredRefreshTokens).all()).toHaveLength(1);
    const consented = await consentPost(await startRequest(clientId), alice);
    const code = new URL((await jsonOf(consented)).redirectTo).searchParams.get("code")!;
    expect((await exchange(clientId, code)).status).toBe(200);
    expect(test.ctx.db.select().from(oauthRetiredRefreshTokens).all()).toEqual([]);
  });

  it("refuses a refresh from another client, and one that asks for more scopes", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, refreshToken } = await connect(alice, ["recipes:read"]);
    expect((await jsonOf(await form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: await registerClient() }))).error).toBe("invalid_grant");
    // A real token used by another client may have leaked, so that one is a warning
    expect(test.logs.find((entry) => entry.message === "Refused an MCP refresh token")?.level).toBe("warn");
    const wider = await form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, scope: "recipes:read recipes:write" });
    expect((await jsonOf(wider)).error).toBe("invalid_scope");
    const same = await form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, scope: "recipes:read" });
    expect(same.status).toBe(200);
  });

  it("ends tokens with the access, and never hands out an access token past it", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, accessToken, refreshToken } = await connect(alice, ["recipes:read"], 30);
    test.ctx.db.update(oauthGrants).set({ expiresAt: new Date(Date.now() - 1000) }).run();
    expect(await works(accessToken)).toBe(false);
    expect((await jsonOf(await form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId }))).error).toBe("invalid_grant");
    expect(test.ctx.db.select().from(oauthGrants).all()).toEqual([]);
  });

  it("refuses an access token that expired", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice);
    test.ctx.db.update(oauthGrants).set({ accessTokenExpiresAt: new Date(Date.now() - 1000) }).run();
    expect(await works(accessToken)).toBe(false);
  });

  it("revokes the connection with either token (RFC 7009)", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, accessToken, refreshToken } = await connect(alice);
    expect((await form("/oauth/revoke", { token: refreshToken, client_id: clientId })).status).toBe(200);
    expect(await works(accessToken)).toBe(false);
    expect((await form("/oauth/revoke", { token: "unknown", client_id: clientId })).status).toBe(200);
  });

  it("does not revoke another client's connection", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken, refreshToken } = await connect(alice);
    expect((await form("/oauth/revoke", { token: refreshToken, client_id: await registerClient() })).status).toBe(200);
    expect(await works(accessToken)).toBe(true);
  });

  it("replaces the old connection when the same app connects again", async () => {
    const alice = await createTestUser(test.ctx);
    const clientId = await registerClient();
    const first = await consentPost(await startRequest(clientId), alice, { scopes: ["recipes:read"], days: 30 });
    const firstCode = new URL((await jsonOf(first)).redirectTo).searchParams.get("code")!;
    const firstTokens = await jsonOf(await exchange(clientId, firstCode));
    const second = await consentPost(await startRequest(clientId), alice, { scopes: ["shopping_list:read"], days: 90 });
    const secondCode = new URL((await jsonOf(second)).redirectTo).searchParams.get("code")!;
    const secondTokens = await jsonOf(await exchange(clientId, secondCode));
    expect(await works(firstTokens.access_token)).toBe(false);
    expect(await works(secondTokens.access_token)).toBe(true);
    expect((await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps).toHaveLength(1);
  });
});

describe("refused tokens", () => {
  it("do not fill the admin log with warnings", async () => {
    for (let i = 0; i < 3; i++) {
      expect((await bearer(`risu_at_made_up_${i}`, "/api/v1/recipes")).status).toBe(401);
      expect((await form("/oauth/token", { grant_type: "refresh_token", refresh_token: `risu_rt_made_up_${i}`, client_id: "x" })).status).toBe(400);
    }
    expect(test.logs.filter((entry) => entry.level === "warn" || entry.level === "error")).toEqual([]);
  });

  it("are limited per client address, at the API and at the token endpoint", async () => {
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const guess = (peerIp: string) => request(app, "/api/v1/mcp", { body: { jsonrpc: "2.0", id: 1, method: "tools/list" }, headers: { ...mcpHeaders, authorization: "Bearer risu_at_guess" }, peerIp });
    for (let i = 0; i < rateLimits.refusedBearer.max; i++) {
      expect((await guess("203.0.113.7")).status).toBe(401);
    }
    expect((await guess("203.0.113.7")).status).toBe(429);
    expect((await guess("203.0.113.8")).status).toBe(401);
    const token = () => app.request("/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=x&client_id=y" }, { peerIp: "203.0.113.9" });
    for (let i = 0; i < 30; i++) {
      expect((await token()).status).toBe(400);
    }
    expect((await token()).status).toBe(429);
  });
});

describe("connected AIs", () => {
  it("lists them with name, scopes, end and last use", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice, ["recipes:read"], 30);
    await works(accessToken);
    const { apps } = await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }));
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({ clientName: "Claude", redirectHost: "127.0.0.1:33418", scopes: ["recipes:read"] });
    expect(new Date(apps[0].expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    expect(apps[0].lastUsedAt).not.toBeNull();
  });

  it("shows the host the codes went to, not just the first address the app registered", async () => {
    const alice = await createTestUser(test.ctx);
    const clientId = (await jsonOf(await register({ redirect_uris: [redirectUri, "https://vscode.dev/redirect"] }))).client_id;
    const location = (await app.request(authorizeUrl(clientId, { redirect_uri: "https://vscode.dev/redirect" }))).headers.get("location")!;
    const consented = await consentPost(new URL(location, testOrigin).searchParams.get("request")!, alice);
    const code = new URL((await jsonOf(consented)).redirectTo).searchParams.get("code")!;
    expect((await exchange(clientId, code, { redirect_uri: "https://vscode.dev/redirect" })).status).toBe(200);
    const { apps } = await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }));
    expect(apps[0].redirectHost).toBe("vscode.dev");
  });

  it("changes the scopes of tokens already out, never past what the user chose", async () => {
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice, ["recipes:read", "shopping_list:read"]);
    const [connected] = (await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps;
    expect((await callTool(accessToken, "get_shopping_list")).isError).toBeFalsy();
    const patched = await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "PATCH", body: { scopes: ["recipes:read"] }, cookie: alice.cookie });
    expect(patched.status).toBe(200);
    expect((await jsonOf(patched)).app.expiresAt).toBe(connected.expiresAt);
    expect((await callTool(accessToken, "get_shopping_list")).isError).toBe(true);
    expect((await callTool(accessToken, "list_recipes")).isError).toBeFalsy();
  });

  it("changes the end when asked, and refuses admin scopes to a user", async () => {
    await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    await connect(alice, ["recipes:read"]);
    const [connected] = (await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps;
    const never = await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "PATCH", body: { scopes: ["recipes:read"], days: 0 }, cookie: alice.cookie });
    expect((await jsonOf(never)).app.expiresAt).toBeNull();
    const admin = await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "PATCH", body: { scopes: ["admin:read"], days: 30 }, cookie: alice.cookie });
    expect(admin.status).toBe(403);
  });

  it("wants an end before adding admin scopes to access that never ends", async () => {
    const admin = await createTestUser(test.ctx);
    await connect(admin, ["recipes:read"], 0);
    const [connected] = (await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: admin.cookie }))).apps;
    const patch = (body: unknown) => request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "PATCH", body, cookie: admin.cookie });
    expect((await patch({ scopes: ["admin:read"] })).status).toBe(400);
    expect((await patch({ scopes: ["admin:read"], days: 30 })).status).toBe(200);
  });

  it("clears away connections that ended when listing", async () => {
    const alice = await createTestUser(test.ctx);
    await connect(alice, ["recipes:read"], 30);
    test.ctx.db.update(oauthGrants).set({ expiresAt: new Date(Date.now() - 1000) }).run();
    expect((await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps).toEqual([]);
    expect(test.ctx.db.select().from(oauthGrants).all()).toEqual([]);
  });

  it("only shows and changes a user's own", async () => {
    const alice = await createTestUser(test.ctx);
    const bob = await createTestUser(test.ctx);
    await connect(alice);
    const [connected] = (await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps;
    expect((await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: bob.cookie }))).apps).toEqual([]);
    expect((await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "PATCH", body: { scopes: ["recipes:read"] }, cookie: bob.cookie })).status).toBe(404);
    expect((await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "DELETE", cookie: bob.cookie })).status).toBe(404);
  });

  it("disconnects: the tokens stop working and it is logged", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, accessToken, refreshToken } = await connect(alice);
    const [connected] = (await jsonOf(await request(app, "/api/v1/oauth/grants", { cookie: alice.cookie }))).apps;
    expect((await request(app, `/api/v1/oauth/grants/${connected.id}`, { method: "DELETE", cookie: alice.cookie })).status).toBe(204);
    expect(await works(accessToken)).toBe(false);
    expect((await jsonOf(await form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId }))).error).toBe("invalid_grant");
    expect(test.logs.some((entry) => entry.message === "MCP access revoked" && entry.fields.reason === "disconnected")).toBe(true);
  });
});

describe("admin scopes", () => {
  it("work for an admin and stop when the role is taken away", async () => {
    const admin = await createTestUser(test.ctx);
    const { accessToken } = await connect(admin, ["admin:read"], 30);
    expect((await callTool(accessToken, "get_admin_overview")).isError).toBeFalsy();
    test.ctx.db.$client.run("UPDATE user SET role = 'user' WHERE id = ?", [admin.id]);
    expect((await callTool(accessToken, "get_admin_overview")).isError).toBe(true);
  });
});

describe("revocation with the account", () => {
  it("ends the connections of a banned user", async () => {
    const admin = await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice);
    expect((await request(app, `/api/v1/admin/users/${alice.id}/ban`, { body: {}, cookie: admin.cookie })).status).toBe(200);
    expect(test.ctx.db.select().from(oauthGrants).where(eq(oauthGrants.userId, alice.id)).all()).toEqual([]);
    expect(await works(accessToken)).toBe(false);
    expect(test.logs.some((entry) => entry.message === "MCP access revoked" && entry.fields.reason === "banned")).toBe(true);
  });

  it("ends them when an admin logs the user out everywhere", async () => {
    const admin = await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice);
    expect((await request(app, `/api/v1/admin/users/${alice.id}/revoke-sessions`, { body: {}, cookie: admin.cookie })).status).toBe(204);
    expect(await works(accessToken)).toBe(false);
  });

  it("removes them with the account", async () => {
    await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    await connect(alice);
    expect((await request(app, "/api/v1/me/delete", { body: { password: testPassword }, cookie: alice.cookie })).status).toBe(204);
    expect(test.ctx.db.select().from(oauthGrants).all()).toEqual([]);
  });

  it("ends them when the password is changed, keeping API keys", async () => {
    const alice = await createTestUser(test.ctx);
    const key = await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "k", scopes: ["recipes:read"] }, cookie: alice.cookie }));
    const { accessToken } = await connect(alice);
    const changed = await request(app, "/api/auth/change-password", { body: { currentPassword: testPassword, newPassword: "a brand new password" }, cookie: alice.cookie });
    expect(changed.status).toBe(200);
    expect(await works(accessToken)).toBe(false);
    expect((await bearer(key.secret, "/api/v1/recipes")).status).toBe(200);
    expect(test.logs.some((entry) => entry.message === "MCP access revoked" && entry.fields.reason === "password changed")).toBe(true);
  });

  it("ends them when the password is reset with a reset link, which also lifts a password lockout", async () => {
    const admin = await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    const { accessToken } = await connect(alice);
    for (let i = 0; i < passwordLockout.maxFailures; i++) {
      recordPasswordFailure(test.ctx.db, alice.email);
    }
    expect(isPasswordLocked(test.ctx.db, alice.email)).toBe(true);
    const { link } = await jsonOf(await request(app, `/api/v1/admin/users/${alice.id}/reset-link`, { body: {}, cookie: admin.cookie }));
    const reset = await request(app, "/api/auth/reset-password", { body: { token: link.split("/").pop(), newPassword: "a brand new password" } });
    expect(reset.status).toBe(200);
    expect(await works(accessToken)).toBe(false);
    expect(isPasswordLocked(test.ctx.db, alice.email)).toBe(false);
  });

  it("refuses to hand out tokens to a banned user", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, code } = await codeFor(alice);
    test.ctx.db.$client.run("UPDATE user SET banned = 1 WHERE id = ?", [alice.id]);
    expect((await jsonOf(await exchange(clientId, code))).error).toBe("invalid_grant");
  });
});

describe("with MCP turned off", () => {
  it("refuses registration, authorization and tokens, and tokens already out stop working", async () => {
    const alice = await createTestUser(test.ctx);
    const { clientId, accessToken, refreshToken } = await connect(alice);
    const requestId = await startRequest(clientId);
    // The same database with MCP switched off in the config
    const off = { ...test.ctx, config: { ...test.ctx.config, mcp: { enabled: false } } };
    app = createApp(off);
    expect((await app.request("/.well-known/oauth-authorization-server")).status).toBe(404);
    const registration = await register();
    expect(registration.status).toBe(403);
    expect((await jsonOf(registration)).error).toBe("access_denied");
    expect((await app.request(authorizeUrl(clientId))).headers.get("location")).toBe("/connect/error?reason=mcp_disabled");
    expect((await jsonOf(await request(app, `/api/v1/oauth/requests/${requestId}`))).error).toBe("mcp_disabled");
    expect((await consentPost(requestId, alice)).status).toBe(404);
    expect((await form("/oauth/token", { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId })).status).toBe(403);
    expect(await works(accessToken)).toBe(false);
  });

  it("is off when the API is off too", async () => {
    start({ RISU_API_ENABLED: "false" });
    expect((await register()).status).toBe(403);
  });
});
