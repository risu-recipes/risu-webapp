import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { solidPng } from "./support/png";
import { signInThroughUi } from "./support/ui";

const recipe = {
  id: "stew",
  title: "Source stew",
  language: "en",
  prepTime: 600,
  cookingTime: 1800,
  amountsTo: { amount: 4, unit: "" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Carrot", amount: 3, unit: "" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Stew everything." }] }],
  url: "/stew",
  picture: "stew.png",
};

test.describe("recipe sources", () => {
  let source: Server;
  let address: string;

  test.beforeAll(async () => {
    source = createServer((request, response) => {
      if (request.url === "/risu-recipes.json") {
        response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ format: "risu-recipes", version: 1, name: "Test Kitchen", recipes: [recipe] }));
      } else if (request.url === "/stew.png") {
        response.writeHead(200, { "Content-Type": "image/png" }).end(solidPng(64));
      } else {
        response.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) => source.listen(0, "127.0.0.1", resolve));
    address = `http://127.0.0.1:${(source.address() as AddressInfo).port}`;
  });

  test.afterAll(() => {
    source.close();
  });

  test("add an address, find, open and copy its recipe, and remove it", async ({ page }) => {
    await signInThroughUi(page, admin.email, admin.password);

    await test.step("the admin sees what the address offers before adding it", async () => {
      await page.goto("/admin");
      await page.getByRole("option", { name: /Recipe sources/ }).click();
      await page.getByRole("link", { name: "Add source" }).click();
      await page.getByRole("radio", { name: "Other address" }).click();
      await page.getByLabel("Address").fill(address);
      await page.getByRole("button", { name: "Check address" }).click();
      await expect(page.getByText("1 recipe · English")).toBeVisible();
      await page.getByRole("button", { name: "Add source" }).click();
      await expect(page.getByRole("heading", { name: "Test Kitchen" })).toBeVisible();
    });

    await test.step("everyone finds the recipe in Discover, with its picture through this server", async () => {
      await page.goto("/discover?q=stew");
      await page.getByRole("button", { name: "Filter and sort" }).click();
      await page.getByRole("radio", { name: "Test Kitchen" }).click();
      await page.getByRole("button", { name: "Done" }).click();
      await page.getByRole("link", { name: /Source stew/ }).click();
      await expect(page.getByRole("heading", { name: "Source stew" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Test Kitchen" })).toHaveAttribute("href", `${address}/stew`);
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("img")].some((img) => img.src.includes("/api/v1/sources/") && img.naturalWidth > 0))).toBe(true);
    });

    await test.step("a copy is an own recipe", async () => {
      await page.getByRole("button", { name: "Save a copy of Source stew" }).click();
      await page.getByRole("button", { name: "Open", exact: true }).click();
      await expect(page).toHaveURL(/\/recipe\/[^/]+$/);
      await expect(page.getByRole("heading", { name: "Source stew" })).toBeVisible();
    });

    await test.step("removing the source takes the recipe out of Discover, while the copy stays", async () => {
      const copyUrl = page.url();
      await page.goto("/admin/sources");
      await page.getByRole("option", { name: /Test Kitchen/ }).click();
      await page.getByRole("button", { name: "Remove" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
      await expect(page.getByText("No sources yet")).toBeVisible();
      await page.goto("/discover?q=source+stew");
      await expect(page.getByRole("link", { name: /Source stew/ })).toHaveCount(0);
      await page.goto(copyUrl);
      await expect(page.getByRole("heading", { name: "Source stew" })).toBeVisible();
    });
  });
});
