import { expect, request, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { E2E_BASE_URL } from "./support/e2eEnv";
import { signInThroughUi } from "./support/ui";

// Builds on the instance and the administrator the flow spec sets up
test("create an API key, call the API with it, and revoke it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The instance is set up by the first project");

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/settings/api-keys");

  const secret = await test.step("create a read-only key and read its secret once", async () => {
    await page.getByLabel("Key name").fill("Home Assistant key");
    await page.getByRole("button", { name: "Create key" }).click();
    const created = page.getByRole("region", { name: "New key created" });
    const shown = (await created.locator("output").textContent()) ?? "";
    expect(shown).toMatch(/^risu_/);
    await expect(page.getByRole("list", { name: "Your keys" })).toContainText("Home Assistant key");
    await created.getByRole("button", { name: "Close" }).click();
    await expect(created).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(shown)).toHaveCount(0);
    return shown;
  });

  const client = await request.newContext({ baseURL: E2E_BASE_URL, extraHTTPHeaders: { Authorization: `Bearer ${secret}` } });

  await test.step("the key reads recipes but cannot write them", async () => {
    expect((await client.get("/api/v1/recipes")).status()).toBe(200);
    const write = await client.post("/api/v1/recipes", { data: { title: "Nope", language: "en" } });
    expect(write.status()).toBe(403);
    expect((await write.json()).error).toBe("insufficient_scope");
  });

  await test.step("the list shows that the key was used", async () => {
    await page.reload();
    await expect(page.getByRole("list", { name: "Your keys" })).toContainText("last used");
  });

  await test.step("a revoked key stops working", async () => {
    await page.getByRole("button", { name: "Revoke Home Assistant key" }).click();
    await page.getByRole("alertdialog", { name: "Revoke Home Assistant key?" }).getByRole("button", { name: "Revoke" }).click();
    await expect(page.getByText("You have no keys yet.")).toBeVisible();
    expect((await client.get("/api/v1/recipes")).status()).toBe(401);
  });

  await test.step("the MCP page shows the address and fills a new key for other clients into the snippet", async () => {
    await page.goto("/settings/mcp");
    await expect(page.getByRole("group", { name: "MCP server URL" })).toContainText(`${E2E_BASE_URL}/api/v1/mcp`);
    await page.getByRole("button", { name: "Other MCP clients" }).click();
    const snippet = page.getByLabel("Other MCP clients", { exact: true }).and(page.locator("pre"));
    await expect(snippet).toContainText("Bearer risu_...");
    await page.getByRole("button", { name: "Create a key for this client" }).click();
    const created = page.getByRole("region", { name: "New key created" });
    const mcpSecret = (await created.locator("output").textContent()) ?? "";
    await expect(snippet).toContainText(`Bearer ${mcpSecret}`);

    const mcp = await request.newContext({ baseURL: E2E_BASE_URL, extraHTTPHeaders: { Authorization: `Bearer ${mcpSecret}`, Accept: "application/json, text/event-stream" } });
    const list = await mcp.post("/api/v1/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} } });
    expect(list.status()).toBe(200);
    expect(await list.text()).toContain("list_recipes");
    await mcp.dispose();
  });

  await client.dispose();
});
