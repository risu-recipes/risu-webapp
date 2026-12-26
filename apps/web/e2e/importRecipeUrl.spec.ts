import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi } from "./support/api";
import { E2E_FIXTURE_PORT } from "./support/e2eEnv";
import { solidPng } from "./support/png";
import { signInThroughUi } from "./support/ui";

const origin = `http://127.0.0.1:${E2E_FIXTURE_PORT}`;

const recipePage = `<!doctype html><html lang="en"><head><title>Chili noodles</title>
<meta property="og:site_name" content="Fixture Kitchen">
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "name": "Fixture Kitchen" },
    {
      "@type": "Recipe",
      "name": "Chili miso noodles",
      "description": "Noodles &amp; a spicy sauce.",
      "image": { "@type": "ImageObject", "url": `${origin}/noodles.png` },
      "recipeYield": "2 servings",
      "prepTime": "PT10M",
      "cookTime": "PT15M",
      "recipeIngredient": ["200 g noodles", "2 tbsp miso paste", "1 chili, sliced"],
      "recipeInstructions": [{ "@type": "HowToStep", "text": "Boil the noodles." }, { "@type": "HowToStep", "text": "Stir in the miso." }],
    },
  ],
})}</script></head><body><h1>Chili noodles</h1></body></html>`;

interface ApiRecipe {
  id: string;
  title: string;
  hasCover: boolean;
  amountsTo: { amount: number; unit: string };
  sources: { name: string; url: string }[];
  ingredientCategories: { ingredients: { name: string; amount: number; unit: string }[] }[];
}

// Builds on the instance and the administrator the flow spec sets up
test("add a recipe from the link of a website, check the form and save it", async ({ page }) => {
  const fixtures = createServer((request, response) => {
    if (request.url === "/chili") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(recipePage);
    } else if (request.url === "/noodles.png") {
      response.writeHead(200, { "content-type": "image/png" }).end(solidPng());
    } else if (request.url === "/plain") {
      response.writeHead(200, { "content-type": "text/html" }).end("<html><body>No recipe here</body></html>");
    } else {
      response.writeHead(404).end("missing");
    }
  });
  await new Promise<void>((resolve) => fixtures.listen(E2E_FIXTURE_PORT, "127.0.0.1", resolve));
  const api = await adminApi();
  let savedId = "";

  try {
    await signInThroughUi(page, admin.email, admin.password);
    await page.goto("/add-recipe?import");
    const link = page.getByLabel("Recipe link");
    await test.step("the two steps for an AI chat stay inside their card on a narrow phone", async () => {
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 360, height: 740 });
      const isOutside = await page.getByRole("button", { name: "Paste answer" }).evaluate((button) => {
        const row = button.parentElement!;
        return row.scrollWidth > row.clientWidth;
      });
      expect(isOutside).toBe(false);
      await page.setViewportSize(size);
    });
    await expect(page.getByRole("heading", { name: "Paste a recipe link" })).toBeVisible();

    await test.step("a page without a recipe says so and keeps the link", async () => {
      await link.fill(`${origin}/plain`);
      await page.getByRole("button", { name: "Import", exact: true }).click();
      await expect(page.getByRole("alert")).toContainText("No recipe found on this page");
      await expect(link).toHaveValue(`${origin}/plain`);
    });

    await test.step("a page that does not exist says so", async () => {
      await link.fill(`${origin}/gone`);
      await page.getByRole("button", { name: "Import", exact: true }).click();
      await expect(page.getByRole("alert")).toContainText("The site says this page doesn't exist");
    });

    await test.step("the link fills in the form, with the cover, and nothing is saved yet", async () => {
      await link.fill(`${origin}/chili`);
      await page.getByRole("button", { name: "Import", exact: true }).click();
      await expect(page.getByRole("heading", { name: "New recipe" })).toBeVisible();
      await expect(page.getByLabel("Title")).toHaveValue("Chili miso noodles");
      await expect(page.getByText(/Read 3 ingredients and 2 steps/)).toBeVisible();
      await page.getByRole("button", { name: "More details" }).click();
      await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Fixture Kitchen");
      await expect(page.getByLabel("URL", { exact: true })).toHaveValue(`${origin}/chili`);
      await expect(page.getByRole("button", { name: "Save recipe" })).toBeEnabled();
      const list = (await (await api.get("/api/v1/recipes?q=Chili%20miso%20noodles")).json()) as { total: number };
      expect(list.total).toBe(0);
    });

    await test.step("saving keeps the recipe, its source and the picture", async () => {
      await page.getByRole("button", { name: "Save recipe" }).click();
      await expect(page).toHaveURL(/\/recipe\/[\w-]+$/);
      savedId = new URL(page.url()).pathname.split("/")[2]!;
      await expect(page.getByRole("heading", { name: "Chili miso noodles" })).toBeVisible();
      await expect.poll(async () => ((await (await api.get(`/api/v1/recipes/${savedId}`)).json()) as ApiRecipe).hasCover).toBe(true);
      const saved = (await (await api.get(`/api/v1/recipes/${savedId}`)).json()) as ApiRecipe;
      expect(saved.amountsTo).toEqual({ amount: 2, unit: "servings" });
      expect(saved.sources).toEqual([{ name: "Fixture Kitchen", url: `${origin}/chili` }]);
      expect(saved.ingredientCategories[0]!.ingredients[0]).toMatchObject({ name: "noodles", amount: 200, unit: "g" });
    });

    await test.step("the source on the recipe opens the website it came from", async () => {
      const opened = page.context().waitForEvent("page");
      await page.getByRole("link", { name: "Fixture Kitchen" }).click();
      const website = await opened;
      await expect(website).toHaveURL(`${origin}/chili`);
      await website.close();
    });
  } finally {
    if (savedId) {
      await api.delete(`/api/v1/recipes/${savedId}`);
    }
    await new Promise<void>((resolve) => fixtures.close(() => resolve()));
  }
});
