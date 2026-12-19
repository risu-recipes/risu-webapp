import type { APIRequestContext } from "@playwright/test";
import type { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { expect, request, test } from "@playwright/test";
import { adminApi, createUser } from "./support/api";
import { E2E_BASE_URL } from "./support/e2eEnv";

// An MCP client as Claude would be one: it registers itself, opens the authorization page in the
// browser and waits for the code on a loopback address. Builds on the instance the flow spec sets up.
const redirectUri = "http://127.0.0.1:47219/callback";
const mcpHeaders = { Accept: "application/json, text/event-stream" };

const base64url = (bytes: Buffer) => bytes.toString("base64url");

async function callTool(client: APIRequestContext, token: string, name: string) {
  const response = await client.post("/api/v1/mcp", {
    headers: { ...mcpHeaders, Authorization: `Bearer ${token}` },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } },
  });
  return response;
}

test("an MCP client connects over OAuth with the permissions chosen on the consent page", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");

  const person = { name: "Grace Hopper", email: "grace@example.com", password: "grace-password-123" };
  const admin = await adminApi();
  await createUser(admin, person);
  await admin.dispose();
  const client = await request.newContext({ baseURL: E2E_BASE_URL });

  const clientId = await test.step("the client registers itself", async () => {
    const response = await client.post("/oauth/register", { data: { client_name: "Test AI", redirect_uris: [redirectUri] } });
    expect(response.status()).toBe(201);
    return (await response.json()).client_id as string;
  });

  const unauthorized = await client.post("/api/v1/mcp", { headers: mcpHeaders, data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} } });
  expect(unauthorized.status()).toBe(401);
  expect(unauthorized.headers()["www-authenticate"]).toContain(`resource_metadata="${E2E_BASE_URL}/.well-known/oauth-protected-resource/api/v1/mcp"`);

  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  // The browser ends at the client's loopback address; nothing listens there, so the page answers for it
  await page.route(`${redirectUri}**`, (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "Back in the app" }));

  await test.step("the authorization page asks to log in first and names the client", async () => {
    const authorize = new URL("/oauth/authorize", E2E_BASE_URL);
    for (const [key, value] of Object.entries({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256", state: "state-123", resource: `${E2E_BASE_URL}/api/v1/mcp` })) {
      authorize.searchParams.set(key, value);
    }
    await page.goto(authorize.toString());
    await expect(page.getByRole("heading", { name: "Log in to connect Test AI" })).toBeVisible();
    await page.getByLabel("Email").fill(person.email);
    await page.getByLabel("Password", { exact: true }).fill(person.password);
    await page.getByRole("button", { name: "Log in" }).click();
  });

  const code = await test.step("the person turns the shopping list off and allows the rest", async () => {
    await expect(page.getByRole("heading", { name: "Test AI wants access to your recipes" })).toBeVisible();
    await expect(page.getByText("Grace Hopper")).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Admin area" })).toHaveCount(0);
    await page.getByRole("radiogroup", { name: "Shopping list" }).getByRole("radio", { name: "Off" }).click();
    const back = page.waitForRequest((sent) => sent.url().startsWith(redirectUri));
    await page.getByRole("button", { name: "Allow access" }).click();
    await expect(page.getByRole("heading", { name: "Test AI is connected" })).toBeVisible();
    const returned = new URL((await back).url());
    // The request goes out before the page arrives there; a later goto would interrupt that navigation
    await page.waitForURL(`${redirectUri}**`);
    expect(returned.searchParams.get("state")).toBe("state-123");
    expect(returned.searchParams.get("iss")).toBe(E2E_BASE_URL);
    return returned.searchParams.get("code") ?? "";
  });

  const accessToken = await test.step("the client trades the code for tokens", async () => {
    const response = await client.post("/oauth/token", {
      form: { grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId, code_verifier: verifier },
    });
    expect(response.status()).toBe(200);
    const tokens = await response.json();
    expect(tokens.refresh_token).toMatch(/^risu_rt_/);
    return tokens.access_token as string;
  });

  await test.step("the token works for what was allowed and is refused for the shopping list", async () => {
    const recipes = await callTool(client, accessToken, "list_recipes");
    expect(recipes.status()).toBe(200);
    expect((await recipes.json()).result.isError).toBeFalsy();
    const list = await (await callTool(client, accessToken, "get_shopping_list")).json();
    expect(list.result.isError).toBe(true);
    expect(JSON.stringify(list.result.content)).toContain("shopping_list:read");
  });

  await test.step("the settings list the connection, and disconnecting ends the token", async () => {
    await page.goto("/settings/mcp");
    const connected = page.getByRole("listbox", { name: "Connected AIs" });
    await expect(connected).toContainText("Test AI");
    await expect(connected).toContainText("Recipes: Read and write");
    await connected.getByRole("option", { name: /Test AI/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Disconnect" }).click();
    await expect(page.getByText("No AI is connected yet. Add the URL in your AI app to connect one.")).toBeVisible();
    expect((await callTool(client, accessToken, "list_recipes")).status()).toBe(401);
  });

  await client.dispose();
});
