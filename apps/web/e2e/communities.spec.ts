import type { OwnInstance } from "./support/ownInstance";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { addFirstStepPicture, createRecipe, newApi, signedInApi } from "./support/api";
import { startOwnInstance } from "./support/ownInstance";
import { solidPng } from "./support/png";
import { signInThroughUi } from "./support/ui";

const lena = { name: "Lena", email: "lena@example.com", password: "plum-cake-2027" };

// Two real servers: the shared one, which the browser uses, and a second one that has the community and a recipe
test.describe("communities", () => {
  let other: OwnInstance;
  let invite: string;

  test.beforeAll(async () => {
    other = await startOwnInstance("community", { RISU_DEFAULTS_INSTANCE_NAME: "Lena's kitchen" });
    const visitor = await newApi(other.baseURL);
    const setup = await visitor.post("/api/v1/setup", { data: { email: lena.email, password: lena.password, displayName: lena.name } });
    expect(setup.ok()).toBe(true);
    await visitor.dispose();
    const otherApi = await signedInApi(lena.email, lena.password, other.baseURL);
    const cake = await createRecipe(otherApi, { title: "Plum cake from afar", visibility: "public" });
    expect((await otherApi.put(`/api/v1/recipes/${cake}/cover`, { data: solidPng(64), headers: { "Content-Type": "image/png" } })).ok()).toBe(true);
    await addFirstStepPicture(otherApi, cake, solidPng(64));
    await createRecipe(otherApi, { title: "Secret cake" });
    const community = await (await otherApi.post("/api/v1/admin/communities", { data: { name: "Friends e2e" } })).json();
    invite = (await (await otherApi.post(`/api/v1/admin/communities/${community.id}/invites`, { data: { label: "Ada" } })).json()).link;
    await otherApi.dispose();
  });

  test.afterAll(async () => {
    await other?.stop();
  });

  test("join with an invite, read, copy and report a recipe of the other server, and leave", async ({ page }) => {
    test.setTimeout(120_000);
    const otherApi = await signedInApi(lena.email, lena.password, other.baseURL);
    await signInThroughUi(page, admin.email, admin.password);

    await test.step("the admin sees who is in the community before joining it", async () => {
      await page.goto("/admin");
      await page.getByRole("option", { name: /Communities/ }).click();
      await page.getByRole("button", { name: "Join with an invite" }).click();
      const sheet = page.getByRole("dialog", { name: "Join a community" });
      await sheet.getByLabel("Invite link").fill(invite);
      await sheet.getByRole("button", { name: "Next" }).click();
      await expect(sheet.getByText("Lena's kitchen")).toBeVisible();
      await sheet.getByRole("button", { name: "Join" }).click();
      await expect(page.getByRole("heading", { name: "Friends e2e" })).toBeVisible();
      await expect(page.getByText("Only the admin server can invite or remove servers.")).toBeVisible();
      expect((await otherApi.get("/api/v1/admin/communities").then((response) => response.json())).items[0].members).toHaveLength(2);
    });

    await test.step("Discover lists its public recipe with the name of the server, and nothing private", async () => {
      await expect(async () => {
        await page.goto("/discover?q=cake");
        await expect(page.getByRole("link", { name: /Plum cake from afar/ })).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 30_000 });
      await expect(page.getByText("Lena's kitchen")).toBeVisible();
      await expect(page.getByText("Secret cake")).toHaveCount(0);
      await page.goto("/discover?q=cake&from=here");
      await expect(page.getByText("Plum cake from afar")).toHaveCount(0);
      await page.goto("/discover?q=cake");
    });

    await test.step("the recipe opens with its pictures, which come from the own server", async () => {
      const pictureHosts = new Set<string>();
      page.on("request", (request) => request.resourceType() === "image" && pictureHosts.add(new URL(request.url()).host));
      await page.getByRole("link", { name: /Plum cake from afar/ }).click();
      await expect(page.getByRole("heading", { name: "Plum cake from afar" })).toBeVisible();
      await expect(page.getByText("by Lena on Lena's kitchen")).toBeVisible();
      await page.getByRole("tab", { name: "Steps" }).click();
      await expect(page.getByText("Mix everything.")).toBeVisible();
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("img")].filter((img) => img.src.includes("/communities/") && img.naturalWidth > 0).length)).toBeGreaterThanOrEqual(2);
      expect(pictureHosts).not.toContain(new URL(other.baseURL).host);
    });

    await test.step("a report reaches the other server, without the name of the person", async () => {
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("option", { name: /Report recipe/ }).click();
      const sheet = page.getByRole("dialog", { name: "Report recipe" });
      await sheet.getByRole("button", { name: "Send report" }).click();
      await expect(sheet).toBeHidden();
      const reports = await (await otherApi.get("/api/v1/admin/reports")).text();
      expect(reports).toContain("Plum cake from afar");
      expect(reports).not.toContain(admin.name);
    });

    await test.step("a copy is an own recipe with the picture", async () => {
      await page.getByRole("button", { name: "Save a copy of Plum cake from afar" }).click();
      await page.getByRole("button", { name: "Open", exact: true }).click();
      await expect(page).toHaveURL(/\/recipe\/[^/]+$/);
      await expect(page.getByRole("heading", { name: "Plum cake from afar" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Edit" }).or(page.getByRole("button", { name: "Edit" })).first()).toBeVisible();
      const copyUrl = page.url();
      await page.goto("/discover?q=cake");
      await page.getByRole("button", { name: "Open your copy of Plum cake from afar" }).click();
      await expect(page).toHaveURL(copyUrl);
    });

    await test.step("while the other server is off, Discover still lists its recipe and the page says why it does not open", async () => {
      await otherApi.dispose();
      await other.stop();
      await page.goto("/discover?q=cake");
      await page.getByRole("link", { name: /Plum cake from afar/ }).click();
      await expect(page.getByRole("heading", { name: "Lena's kitchen does not answer" })).toBeVisible();
    });

    await test.step("leaving takes the recipes out of Discover", async () => {
      await page.goto("/admin/communities");
      await page.getByRole("option", { name: /Friends e2e/ }).click();
      await page.getByRole("button", { name: "Leave community" }).click();
      await page.getByRole("button", { name: "Leave", exact: true }).click();
      await expect(page.getByText("No communities yet")).toBeVisible();
      await page.goto("/discover?q=cake");
      await expect(page.getByText("Plum cake from afar")).toHaveCount(0);
    });
  });
});
