import type { Locator, Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi, createRecipe, createUser, signedInApi } from "./support/api";
import { signInThroughUi } from "./support/ui";
import { unzipEntries } from "./support/zip";

const owner = { name: "Mia", email: "mia.reports@example.com", password: "plum-cake-2027" };
const reporter = { name: "Leo", email: "leo.reports@example.com", password: "green-curry-2027" };
const reportedPerson = { name: "Ole", email: "ole.reports@example.com", password: "rhubarb-pie-2027" };
const exporter = { name: "Ida", email: "ida.export@example.com", password: "barley-soup-2027" };

test("a reported recipe is made private by the admin and the report moves to Resolved", async ({ page }) => {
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
    await expect(page).toHaveURL(/filter=closed/);
    await expect(page.getByRole("radio", { name: "Resolved" })).toBeChecked();
  });

  await test.step("the recipe is private now", async () => {
    const response = await reporterApi.get(`/api/v1/recipes/${recipeId}`);
    expect(response.status()).toBe(404);
  });

  await ownerApi.dispose();
  await reporterApi.dispose();
});

test("a profile is reported from its menu and shows in the admin's reports", async ({ page }) => {
  const api = await adminApi();
  const personId = await createUser(api, reportedPerson);
  await api.dispose();
  const personApi = await signedInApi(reportedPerson.email, reportedPerson.password);
  const { user: { username } } = await (await personApi.get("/api/v1/me")).json();
  await personApi.dispose();

  await signInThroughUi(page, admin.email, admin.password);
  await test.step("the own profile cannot be reported", async () => {
    await page.goto("/u/ada");
    await expect(page.getByRole("heading", { name: "Ada", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Profile options" })).toHaveCount(0);
  });

  const report = async () => {
    await page.getByRole("button", { name: "Profile options" }).click();
    await page.getByRole("option", { name: "Report profile" }).click();
    const sheet = page.getByRole("dialog", { name: "Report profile" });
    await sheet.getByLabel("Tell the admins more (optional)").fill("Rude words in the bio");
    await sheet.getByRole("button", { name: "Send report" }).click();
  };

  await test.step("somebody else's profile can, but only once", async () => {
    await page.goto(`/u/${username}`);
    await report();
    await expect(page.getByText("Report sent. Thank you.")).toBeVisible();
    await report();
    await expect(page.getByText("You already reported this profile.")).toBeVisible();
  });

  await test.step("the report names the person and leads to the profile", async () => {
    await page.goto("/admin/reports");
    await page.getByRole("option", { name: /Ole/ }).click();
    await expect(page.getByText("Rude words in the bio")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open profile" })).toHaveAttribute("href", `/u/${username}`);
  });

  const adminSession = await adminApi();
  const open = await (await adminSession.get("/api/v1/admin/reports")).json();
  expect(open.items).toContainEqual(expect.objectContaining({ targetType: "user", targetId: personId, title: "Ole" }));
  await adminSession.dispose();
});

/** Opens the ⋯ of a backup and picks one of its rows */
async function chooseFor(page: Page, row: Locator, action: string) {
  await row.getByRole("button", { name: /^Options for/ }).click();
  await page.getByRole("option", { name: action }).click();
}

test("an admin makes a backup, downloads it and deletes it", async ({ page }) => {
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin");
  await page.getByRole("option", { name: /Backups/ }).click();
  const manual = page.locator(".list-row", { hasText: "Manual backup" });
  const scheduled = page.locator(".list-row", { hasText: "Scheduled backup" }).filter({ hasText: "AUTO" });

  await test.step("the scheduled backup made at startup is listed, marked as automatic", async () => {
    await expect(scheduled).toHaveCount(1);
    await expect(manual).toHaveCount(0);
  });

  await test.step("back up now lists a manual backup", async () => {
    await page.getByRole("button", { name: "Back up now" }).click();
    await expect(page.getByText("Backup created").first()).toBeVisible();
    await expect(manual).toHaveCount(1);
  });

  await test.step("the download is the SQLite database", async () => {
    const downloading = page.waitForEvent("download");
    await chooseFor(page, manual, "Download");
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^backup-.*\.db$/);
    const file = await readFile((await download.path()) ?? "");
    expect(file.subarray(0, 15).toString("latin1")).toBe("SQLite format 3");
  });

  await test.step("deleting asks to confirm and removes only that backup", async () => {
    await chooseFor(page, manual, "Delete backup");
    await expect(page.getByText("Delete this backup?")).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(manual).toHaveCount(0);
    await expect(scheduled).toHaveCount(1);
  });
});

test("an admin sets up the automatic backups", async ({ page }) => {
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/backups");

  await test.step("a weekly schedule, which is still there after a reload", async () => {
    await page.getByRole("option", { name: /Schedule/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Weekly" }).click();
    await sheet.getByRole("button", { name: "Thu" }).click();
    await sheet.getByLabel("At", { exact: true }).fill("04:30");
    await expect(sheet.getByText("Every Monday and Thursday at 04:30")).toBeVisible();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(sheet).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Mon and Thu, 04:30")).toBeVisible();
  });

  await test.step("the number to keep follows clicks in a row, the keyboard and typing", async () => {
    const row = page.locator(".list-row", { hasText: "Backups to keep" });
    const field = row.getByRole("textbox");
    await expect(field).toHaveValue("7");
    // A mouse, as a button that is switched off meanwhile would lose the focus and the field its new number
    const more = row.getByRole("button", { name: /Increase/ });
    await more.click();
    await more.click();
    await more.click();
    await expect(field).toHaveValue("10");
    await field.fill("120");
    await field.press("Enter");
    await field.press("ArrowUp");
    await field.press("ArrowUp");
    await expect(field).toHaveValue("122");
    await page.getByText("Before an update", { exact: true }).click();
    await expect(page.getByText("Copies to keep")).toHaveCount(0);
    await expect.poll(async () => (await (await page.request.get("/api/v1/admin/backups")).json()).settings).toMatchObject({ scheduledKeep: 122, beforeUpdate: false });
    await page.reload();
    await expect(field).toHaveValue("122");
  });
});

test("restoring a backup brings back the state of then, for everyone", async ({ page, browser }) => {
  // The server restarts, and everyone signs in again
  test.setTimeout(120_000);
  const shopper = { name: "Nia", email: `nia.${Date.now()}@example.com`, password: "leek-potato-2027" };
  const api = await adminApi();
  await createUser(api, shopper);
  const other = await (await browser.newContext()).newPage();
  await signInThroughUi(other, shopper.email, shopper.password);
  await other.goto("/shopping-list");
  const add = async (item: string, tab = other) => {
    await tab.getByRole("textbox", { name: "Add an item" }).fill(item);
    await tab.getByRole("textbox", { name: "Add an item" }).press("Enter");
    await expect(tab.getByRole("checkbox", { name: item })).toBeVisible();
  };
  await add("Milk");
  const asleep = await other.context().newPage();
  await asleep.goto("/shopping-list");

  await signInThroughUi(page, admin.email, admin.password);
  await page.goto("/admin/backups");
  await page.getByRole("button", { name: "Back up now" }).click();
  await expect(page.getByText("Backup created").first()).toBeVisible();
  await add("Eggs");
  await add("Butter", asleep);
  const network = await asleep.context().newCDPSession(asleep);
  const setOffline = (offline: boolean) => network.send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await setOffline(true);
  const laterId = await createRecipe(api, { title: "Made after the backup" });
  await api.dispose();

  await test.step("restoring wants the word typed and says what happens", async () => {
    // The newest is the first
    await chooseFor(page, page.locator(".list-row", { hasText: "Manual backup" }).first(), "Restore");
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByRole("button", { name: "Restore" })).toBeDisabled();
    await dialog.getByRole("textbox", { name: "Type \"restore\" to confirm" }).fill("restore");
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(page.getByRole("heading", { name: "Restoring the backup" })).toBeFocused();
  });

  await test.step("the page goes on to the login, and what was made since is gone", async () => {
    await page.waitForURL(/\/login/, { timeout: 60_000 });
    await signInThroughUi(page, admin.email, admin.password);
    expect((await page.request.get(`/api/v1/recipes/${laterId}`)).status()).toBe(404);
    await page.goto("/admin/backups");
    await expect(page.locator(".list-row", { hasText: "Before a restore" }).first()).toBeVisible();
  });

  await test.step("others log in again and see the list of then, not the one they had open", async () => {
    await other.waitForURL(/\/login/, { timeout: 60_000 });
    await other.getByLabel("Email").fill(shopper.email);
    await other.getByLabel("Password", { exact: true }).fill(shopper.password);
    await other.getByLabel("Password", { exact: true }).press("Enter");
    await expect(other.getByRole("checkbox", { name: "Milk" })).toBeVisible();
    await expect(other.getByRole("checkbox", { name: "Eggs" })).toHaveCount(0);
    await add("Bread");
  });

  await test.step("a tab that slept through it all, and never saw the login, does as well", async () => {
    await setOffline(false);
    await expect(asleep.getByRole("checkbox", { name: "Bread" })).toBeVisible({ timeout: 40_000 });
    await expect(asleep.getByRole("checkbox", { name: "Butter" })).toHaveCount(0);
    await other.context().close();
  });
});

test("a user downloads their data as a zip and it holds their recipe titles", async ({ page }) => {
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
