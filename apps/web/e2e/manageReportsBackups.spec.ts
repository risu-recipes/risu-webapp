import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";
import { unzipEntries } from "./support/zip";

const owner = { name: "Mia", email: "mia.reports@example.com", password: "plum-cake-2027" };
const reporter = { name: "Leo", email: "leo.reports@example.com", password: "green-curry-2027" };
const exporter = { name: "Ida", email: "ida.export@example.com", password: "barley-soup-2027" };

test("a reported recipe is made private by the admin and the report moves to Resolved", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const api = await adminApi();
  await createUser(api, owner);
  await createUser(api, reporter);
  await api.dispose();

  const ownerApi = await signedInApi(owner.email, owner.password);
  const recipeId = await createRecipe(ownerApi, { title: "Reported plum cake", visibility: "public" });

  const reporterApi = await signedInApi(reporter.email, reporter.password);
  const report = await reporterApi.post("/api/v1/reports", { data: { targetType: "recipe", targetId: recipeId, reason: "copyright", note: "Copied from a cookbook" } });
  expect(report.status()).toBe(201);

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin");
  await expect(page.getByText("1 open report")).toBeVisible();
  await page.getByRole("option", { name: /Reports/ }).click();

  await test.step("the report is listed with its reason", async () => {
    await expect(page.getByRole("option", { name: /Reported plum cake/ })).toBeVisible();
    await expect(page.getByText("by Mia")).toBeVisible();
    await expect(page.getByText("Copyright", { exact: true })).toBeVisible();
  });

  await test.step("the report page shows the report and making private asks to confirm", async () => {
    await page.getByRole("option", { name: /Reported plum cake/ }).click();
    await expect(page).toHaveURL(/\/admin\/reports\/[^/?]+$/);
    await expect(page.getByRole("heading", { name: "Report", exact: true })).toBeVisible();
    await expect(page.getByText("Recipe · by Mia · public")).toBeVisible();
    await expect(page.getByText("Copied from a cookbook")).toBeVisible();
    await page.getByRole("button", { name: "Make private" }).click();
    await expect(page.getByText("Make this private?")).toBeVisible();
    await page.getByLabel("Note (optional)").fill("Please use your own words");
    await page.getByRole("alertdialog").getByRole("button", { name: "Make private" }).click();
  });

  await test.step("the report is gone from Open and listed under Resolved", async () => {
    await expect(page.getByText("No open reports")).toBeVisible();
    await page.getByRole("radio", { name: "Resolved" }).click();
    await expect(page.getByRole("option", { name: /Reported plum cake/ })).toBeVisible();
    await page.getByRole("option", { name: /Reported plum cake/ }).click();
    await expect(page.getByText(/Made private · Ada · Please use your own words/)).toBeVisible();
  });

  await test.step("going back keeps the Resolved filter", async () => {
    await page.goBack();
    await expect(page).toHaveURL(/status=resolved/);
    await expect(page.getByRole("radio", { name: "Resolved" })).toBeChecked();
  });

  await test.step("the recipe is private now", async () => {
    const response = await reporterApi.get(`/api/v1/recipes/${recipeId}`);
    expect(response.status()).toBe(404);
  });

  await ownerApi.dispose();
  await reporterApi.dispose();
});

test("an admin makes a backup, downloads it and deletes it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin");
  await page.getByRole("option", { name: /Backups/ }).click();
  const manual = page.locator(".list-row", { hasText: "Manual backup" });

  await test.step("the daily backup made at startup is listed, marked as automatic", async () => {
    const daily = page.locator(".list-row", { hasText: "Daily backup" });
    await expect(daily).toHaveCount(1);
    await expect(daily.getByText("AUTO")).toBeVisible();
    await expect(manual).toHaveCount(0);
  });

  await test.step("back up now lists a manual backup", async () => {
    await page.getByRole("button", { name: "Back up now" }).click();
    await expect(page.getByText("Backup created").first()).toBeVisible();
    await expect(manual).toHaveCount(1);
  });

  await test.step("the download is the SQLite database", async () => {
    const downloading = page.waitForEvent("download");
    await manual.getByRole("link", { name: "Download" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^backup-.*\.db$/);
    const file = await readFile((await download.path()) ?? "");
    expect(file.subarray(0, 15).toString("latin1")).toBe("SQLite format 3");
  });

  await test.step("deleting asks to confirm and removes only that backup", async () => {
    await manual.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Delete this backup?")).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(manual).toHaveCount(0);
    await expect(page.locator(".list-row", { hasText: "Daily backup" })).toHaveCount(1);
  });
});

test("a user downloads their data as a zip and it holds their recipe titles", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");

  const adminSession = await adminApi();
  await createUser(adminSession, exporter);
  await adminSession.dispose();

  const api = await signedInApi(exporter.email, exporter.password);
  await createRecipe(api, { title: "Export soup" });
  await createRecipe(api, { title: "Export salad", visibility: "public" });
  await api.dispose();

  await signInThroughUi(page, exporter.email, exporter.password);
  await page.goto("/settings/data");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^risu-export-[\w-]+-\d{4}-\d{2}-\d{2}\.zip$/);
  const data = JSON.parse(unzipEntries(await readFile((await download.path()) ?? "")).get("export.json")!.toString("utf8"));
  const titles = data.recipes.map((recipe: { title: string }) => recipe.title);
  expect(titles).toEqual(expect.arrayContaining(["Export soup", "Export salad"]));
});
