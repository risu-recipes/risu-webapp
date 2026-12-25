import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { adminApi } from "./support/api";
import { signInThroughUi } from "./support/ui";

// Builds on the instance and the administrator the setup project makes
test("a cooking timer survives a reload, and leaving with it running asks first", async ({ page }) => {
  test.setTimeout(90_000);

  const api = await adminApi();
  const created = await api.post("/api/v1/recipes", {
    data: {
      title: "Timer e2e",
      language: "en",
      stepCategories: [{ name: "Curry", steps: [{ text: "Simmer for 10 minutes." }, { text: "Serve." }] }],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  // A clock the test can move on, so no test waits for minutes to pass
  await page.clock.install();
  await signInThroughUi(page, admin.email, admin.password);
  await page.goto(`/recipe/${id}`);
  await page.getByRole("button", { name: "Start cooking" }).click();
  await expect(page.getByText("Step 1 of 2", { exact: true })).toBeVisible();

  await test.step("the time in the step starts a timer", async () => {
    await expect(page.locator(".timer-mention")).toHaveText("10 minutes");
    await page.getByRole("button", { name: "Start 10 min timer" }).click();
    await expect(page.getByRole("timer")).toContainText(/10:00|09:5\d/);
  });

  await test.step("after a reload it still runs, with the time that passed taken off", async () => {
    await page.clock.fastForward("02:00");
    await page.reload();
    await expect(page.getByText("Step 1 of 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("timer")).toContainText(/0[78]:\d\d/);
    await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  });

  await test.step("on the next step it waits above the buttons", async () => {
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByRole("button", { name: /Step 1 · Curry/ })).toBeVisible();
  });

  await test.step("leaving asks first; keeping cooking stays, and the back gesture asks too", async () => {
    await page.getByRole("button", { name: "Leave cooking mode" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("Stop cooking?")).toBeVisible();
    await expect(dialog.getByText("1 timer is still running. Leaving cooking mode stops it.")).toBeVisible();
    await dialog.getByRole("button", { name: "Keep cooking" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/recipe/${id}/cook$`));

    await page.goBack();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "Stop timers and leave" }).click();
    await expect(page).toHaveURL(new RegExp(`/recipe/${id}\\?tab=steps$`));
  });

  await test.step("the timer is gone when cooking mode opens again", async () => {
    await page.getByRole("button", { name: /^(Start cooking|Continue in cooking mode)$/ }).click();
    await expect(page.getByText("Step 2 of 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Step 1 · Curry/ })).toHaveCount(0);
  });

  await test.step("leaving goes back to the recipe, which is in the history only once", async () => {
    await page.getByRole("button", { name: "Leave cooking mode" }).click();
    await expect(page).toHaveURL(new RegExp(`/recipe/${id}\\?tab=steps$`));
    await expect(page.getByRole("button", { name: "Continue in cooking mode" })).toBeVisible();
    await page.goBack();
    await expect(page).not.toHaveURL(/\/recipe\//);
  });

  await api.delete(`/api/v1/recipes/${id}`);
  await api.dispose();
});
