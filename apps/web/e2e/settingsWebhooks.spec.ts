import type { IncomingHttpHeaders } from "node:http";
import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { admin } from "./support/accounts";
import { signInThroughUi } from "./support/ui";

interface Received {
  headers: IncomingHttpHeaders;
  body: string;
}

// Builds on the instance and the administrator the flow spec sets up
test("add a webhook that points at a local receiver and send a test", async ({ page }) => {
  const received: Received[] = [];
  const receiver = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received.push({ headers: request.headers, body: Buffer.concat(chunks).toString() });
      response.writeHead(200).end("ok");
    });
  });
  await new Promise<void>((resolve) => receiver.listen(0, "127.0.0.1", resolve));
  const address = receiver.address();
  const port = typeof address === "object" && address ? address.port : 0;

  try {
    await signInThroughUi(page, admin.email, admin.password);
    await page.goto("/settings/webhooks");

    const secret = await test.step("add the webhook and read its signing secret once", async () => {
      await page.getByRole("button", { name: "New webhook" }).click();
      const sheet = page.getByRole("dialog", { name: "New webhook" });
      await sheet.getByLabel("URL").fill(`http://127.0.0.1:${port}/hook`);
      await sheet.getByText("Recipe created", { exact: true }).click();
      await expect(sheet.getByRole("checkbox", { name: "Recipe created" })).toBeChecked();
      await sheet.getByRole("button", { name: "Add webhook" }).click();
      const created = page.getByRole("dialog", { name: "Signing secret" });
      const shown = (await created.locator("output").textContent()) ?? "";
      expect(shown.length).toBeGreaterThan(10);
      await created.getByRole("button", { name: "Done" }).click();
      await expect(created).toHaveCount(0);
      return shown;
    });

    const sheet = page.getByRole("dialog", { name: "Edit webhook" });
    await test.step("a webhook in the list opens its sheet", async () => {
      await page.getByRole("button", { name: `http://127.0.0.1:${port}/hook` }).click();
      await expect(sheet.getByLabel("URL")).toHaveValue(`http://127.0.0.1:${port}/hook`);
    });

    await test.step("Send test reaches the receiver, signed, and shows in the deliveries", async () => {
      await sheet.getByRole("button", { name: "Send test" }).click();
      await expect(page.getByText("The test arrived (200)")).toBeVisible();
      expect(received).toHaveLength(1);
      expect(received[0].headers["x-webhook-event"]).toBe("ping");
      expect(received[0].headers["x-webhook-signature"]).toMatch(/^sha256=[0-9a-f]{64}$/);
      expect(JSON.parse(received[0].body).event).toBe("ping");
      const deliveries = sheet.getByRole("list", { name: "Recent deliveries" });
      await expect(deliveries).toContainText("Test");
      await expect(deliveries).toContainText("200 OK");
      expect(secret).not.toBe("");
    });

    await test.step("a new secret can be made and the webhook deleted", async () => {
      await sheet.getByRole("button", { name: "Regenerate secret", exact: true }).click();
      await page.getByRole("alertdialog", { name: "Make a new secret?" }).getByRole("button", { name: "Regenerate secret", exact: true }).click();
      const renewed = page.getByRole("dialog", { name: "Signing secret" });
      await expect(renewed.locator("output")).not.toHaveText(secret);
      await renewed.getByRole("button", { name: "Done" }).click();
      await page.getByRole("button", { name: `http://127.0.0.1:${port}/hook` }).click();
      const remove = sheet.getByRole("button", { name: "Delete webhook", exact: true });
      // The sheet scrolls here, which must not squash its buttons
      expect((await remove.boundingBox())?.height).toBeGreaterThanOrEqual(36);
      await remove.click();
      await page.getByRole("alertdialog", { name: "Delete this webhook?" }).getByRole("button", { name: "Delete webhook", exact: true }).click();
      await expect(page.getByText("You have no webhooks yet.")).toBeVisible();
      await expect(sheet).toHaveCount(0);
    });
  } finally {
    receiver.close();
  }
});
