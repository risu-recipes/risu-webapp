import type { MailInstance } from "./support/mailInstance";
import type { SmtpSink } from "./support/smtpSink";
import { expect, test } from "@playwright/test";
import { createUser, newApi, signedInApi } from "./support/api";
import { startMailInstance } from "./support/mailInstance";
import { startSmtpSink } from "./support/smtpSink";

const owner = { name: "Admin Mailer", email: "mailer.admin@example.com", password: "admin-password-2027" };
const user = { name: "Fay Forgetful", email: "fay@example.com", password: "old-password-2027" };
const newPassword = "lentil-salad-2027";

// Needs a server that can send mail, which the shared one cannot (see support/mailInstance.ts): this spec starts its own, with an SMTP sink.
test.describe("forgot password by email", () => {
  let sink: SmtpSink;
  let instance: MailInstance;

  test.beforeAll(async ({ browserName: _ }, testInfo) => {
    if (testInfo.project.name !== "mobile") return;
    sink = await startSmtpSink();
    instance = await startMailInstance(sink.port);
    const api = await newApi(instance.baseURL);
    const setup = await api.post("/api/v1/setup", { data: { email: owner.email, password: owner.password, displayName: owner.name } });
    expect(setup.ok()).toBe(true);
    await api.dispose();
    const admin = await signedInApi(owner.email, owner.password, instance.baseURL);
    await createUser(admin, user, instance.baseURL);
    await admin.dispose();
  });

  test.afterAll(async () => {
    await instance?.stop();
    await sink?.close();
  });

  test("an email asks for a link, the mailed link sets a new password, and an unknown address gets nothing", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The mail server is started once");

    await test.step("the login page leads to the form, and an unknown address looks the same as a known one", async () => {
      await page.goto(`${instance.baseURL}/login`);
      await page.getByRole("link", { name: "Forgot password?" }).click();
      await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
      await page.getByLabel("Email").fill("nobody@example.com");
      await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
      await expect(page.getByText("nobody@example.com")).toBeVisible();
    });

    let link = "";
    await test.step("the known address gets the mail with the link", async () => {
      await page.goto(`${instance.baseURL}/forgot-password`);
      await page.getByLabel("Email").fill(user.email);
      await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
      const mail = await sink.waitForMail(user.email, /password/i);
      expect(mail.from).toBe("risu@example.com");
      link = new RegExp(`${instance.baseURL.replace(/[.:/]/g, "\\$&")}/reset-password/[\\w.~-]+`).exec(mail.body)?.[0] ?? "";
      expect(link).not.toBe("");
      // Nothing went to the unknown address
      expect(sink.mails.filter((item) => item.to.includes("nobody@example.com"))).toEqual([]);
    });

    await test.step("the link sets a new password, which works at the login", async () => {
      await page.goto(link);
      await page.getByLabel("New password", { exact: true }).fill(newPassword);
      await page.getByLabel("Repeat new password").fill(newPassword);
      await page.getByRole("button", { name: "Save password" }).click();
      await expect(page).toHaveURL(/\/login$/);
      await page.getByLabel("Email").fill(user.email);
      await page.getByLabel("Password", { exact: true }).fill(newPassword);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page.getByRole("searchbox", { name: "Search recipes" })).toBeVisible();
    });

    await test.step("the link works once", async () => {
      await page.context().clearCookies();
      await page.goto(link);
      await page.getByLabel("New password", { exact: true }).fill(newPassword);
      await page.getByLabel("Repeat new password").fill(newPassword);
      await page.getByRole("button", { name: "Save password" }).click();
      await expect(page.getByRole("heading", { name: "This link has expired or was already used" })).toBeVisible();
    });
  });
});
