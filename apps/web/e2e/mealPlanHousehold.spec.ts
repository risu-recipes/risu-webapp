import type { APIRequestContext, Page } from "@playwright/test";
import { devices, expect, test } from "@playwright/test";
import { adminApi, createUser, signedInApi } from "./support/api";
import { E2E_BASE_URL } from "./support/e2eEnv";
import { signInThroughUi } from "./support/ui";

const mona = { name: "Mona", email: "mona@example.com", password: "lemon-tart-2027" };
const nils = { name: "Nils", email: "nils@example.com", password: "plum-cake-2027" };

// The household's zone is 14 hours ahead of UTC and the members' own zone 11 hours behind it, so the dates of the two never agree
const householdZone = "Pacific/Kiritimati";
const ownZone = "Pacific/Pago_Pago";
const dateIn = (timeZone: string) => new Date().toLocaleDateString("sv", { timeZone });

const todayCard = (page: Page) => page.locator(".plan-day[data-today=true]");

async function planToday(api: APIRequestContext): Promise<string> {
  const date = dateIn(householdZone);
  const response = await api.get(`/api/v1/meal-plan?from=${date}&to=${date}`);
  expect(response.ok()).toBe(true);
  return (await response.json()).plan.today;
}

test("two household members share one meal plan in the household's time zone, and leaving gives back the own plan", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The accounts are made by the first project");
  test.setTimeout(150_000);

  const admin = await adminApi();
  await createUser(admin, mona);
  await createUser(admin, nils);
  await admin.dispose();
  const monaApi = await signedInApi(mona.email, mona.password);
  const nilsApi = await signedInApi(nils.email, nils.password);
  for (const api of [monaApi, nilsApi]) {
    expect((await api.patch("/api/v1/me/preferences", { data: { timezone: ownZone } })).ok()).toBe(true);
  }

  await test.step("Nils has a plan of his own before he joins", async () => {
    const slots = (await (await nilsApi.get(`/api/v1/meal-plan?from=${dateIn(ownZone)}&to=${dateIn(ownZone)}`)).json()).plan.slots as { id: string; key: string | null }[];
    const dinner = slots.find((slot) => slot.key === "dinner")!;
    const entry = await nilsApi.post("/api/v1/meal-plan/entries", { data: { date: dateIn(ownZone), slotId: dinner.id, title: "Nils solo dinner" } });
    expect(entry.ok()).toBe(true);
  });

  await test.step("Mona starts a household in a far zone and Nils joins it", async () => {
    const created = await monaApi.post("/api/v1/household", { data: { name: "Casa", timezone: householdZone } });
    expect(created.status()).toBe(201);
    const invite = await monaApi.post("/api/v1/household/invites", { data: { username: "nils" } });
    expect(invite.status()).toBe(201);
    const { invites } = (await (await nilsApi.get("/api/v1/household/invites/received")).json()) as { invites: { id: string }[] };
    const accepted = await nilsApi.post(`/api/v1/household/invites/${invites[0]!.id}/accept`, { data: { confirm: true } });
    expect(accepted.ok()).toBe(true);
  });

  await test.step("the household's zone decides what today is, for both", async () => {
    expect(await planToday(monaApi)).toBe(dateIn(householdZone));
    expect(await planToday(nilsApi)).toBe(dateIn(householdZone));
  });

  await signInThroughUi(page, mona.email, mona.password);
  const nilsContext = await browser.newContext({ ...devices["Pixel 7"], baseURL: E2E_BASE_URL });
  const nilsPage = await nilsContext.newPage();
  await signInThroughUi(nilsPage, nils.email, nils.password);
  await page.goto("/meal-plan");
  await nilsPage.goto("/meal-plan");

  await test.step("the page marks the household's today", async () => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: householdZone, weekday: "short", day: "numeric" }).formatToParts(new Date());
    const weekday = parts.find((part) => part.type === "weekday")!.value;
    const day = parts.find((part) => part.type === "day")!.value;
    const expected = new RegExp(`^${weekday} ${day}, today$`);
    await expect(todayCard(page)).toHaveAccessibleName(expected);
    await expect(todayCard(nilsPage)).toHaveAccessibleName(expected);
  });

  await test.step("Nils does not see his own plan while he is in the household", async () => {
    await expect(nilsPage.getByText("Nils solo dinner")).toHaveCount(0);
  });

  await test.step("a meal Mona plans shows for Nils, and one Nils plans shows for Mona without reloading", async () => {
    await todayCard(page).getByRole("button", { name: /Add recipe for Dinner/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Own text" }).click();
    await dialog.getByRole("textbox", { name: "Meal" }).fill("Mona pancakes");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(todayCard(page).getByRole("button", { name: /Mona pancakes/ })).toBeVisible();
    await expect(todayCard(nilsPage).getByRole("button", { name: /Mona pancakes/ })).toBeVisible();

    await todayCard(nilsPage).getByRole("button", { name: /Add recipe for Lunch/ }).click();
    const nilsDialog = nilsPage.getByRole("dialog");
    await nilsDialog.getByRole("radio", { name: "Own text" }).click();
    await nilsDialog.getByRole("textbox", { name: "Meal" }).fill("Nils soup");
    await nilsDialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(todayCard(page).getByRole("button", { name: /Nils soup/ })).toBeVisible();
  });

  await test.step("after leaving, Nils has his own plan again, without the household's meals", async () => {
    await nilsPage.goto("/settings/household");
    await nilsPage.getByRole("button", { name: "Leave household" }).click();
    await nilsPage.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(nilsPage.getByText("What a household shares")).toBeVisible();
    await nilsPage.goto("/meal-plan");
    await expect(nilsPage.getByRole("heading", { name: "Meal plan" })).toBeVisible();
    await expect(nilsPage.getByRole("button", { name: /Mona pancakes/ })).toHaveCount(0);
    await expect(nilsPage.getByRole("button", { name: /Nils soup/ })).toHaveCount(0);
    await expect(nilsPage.getByRole("button", { name: /Nils solo dinner/ })).toBeVisible();
    // Mona keeps the household plan with both meals
    await page.reload();
    await expect(todayCard(page).getByRole("button", { name: /Mona pancakes/ })).toBeVisible();
    await expect(todayCard(page).getByRole("button", { name: /Nils soup/ })).toBeVisible();
  });

  await nilsContext.close();
  await monaApi.dispose();
  await nilsApi.dispose();
});
