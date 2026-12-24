import type { PublicInstance } from "@risu/shared/instance";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "@/test/instanceFixtures";
import { makeDelivery, makeWebhook } from "@/test/webhookFixtures";
import { Webhooks } from "./webhooks";

const mocks = vi.hoisted(() => ({
  listWebhooks: vi.fn(),
  getWebhook: vi.fn(),
  createWebhook: vi.fn(),
  updateWebhook: vi.fn(),
  deleteWebhook: vi.fn(),
  regenerateWebhookSecret: vi.fn(),
  sendTestWebhook: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  instance: null as PublicInstance | null,
}));

vi.mock("@/api/webhooks", () => ({
  listWebhooks: mocks.listWebhooks,
  getWebhook: mocks.getWebhook,
  createWebhook: mocks.createWebhook,
  updateWebhook: mocks.updateWebhook,
  deleteWebhook: mocks.deleteWebhook,
  regenerateWebhookSecret: mocks.regenerateWebhookSecret,
  sendTestWebhook: mocks.sendTestWebhook,
}));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <Webhooks />
    </MemoryRouter>
  );

describe("webhooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listWebhooks.mockResolvedValue([makeWebhook()]);
    mocks.getWebhook.mockResolvedValue({ webhook: makeWebhook(), deliveries: [makeDelivery(), makeDelivery({ id: "d2", status: "failed", httpStatus: 500 })] });
    mocks.instance = testInstance();
  });

  it("shows a hint instead of the webhooks when the server has them turned off", () => {
    mocks.instance = testInstance({ webhooksEnabled: false });
    renderPage();
    expect(screen.getByText("Your admin turned this off on this server.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New webhook" })).toBeNull();
    expect(mocks.listWebhooks).not.toHaveBeenCalled();
  });

  it("lists the webhooks with their events and last delivery", async () => {
    renderPage();
    const card = await screen.findByRole("button", { name: "http://homeassistant.local:8123/api/webhook/x" });
    expect(card.textContent).toContain("Shopping list changed");
    expect(card.textContent).toContain("200 OK");
  });

  it("marks a webhook that was switched off after failures", async () => {
    mocks.listWebhooks.mockResolvedValue([makeWebhook({ active: false, disabledReason: "failures" })]);
    renderPage();
    expect((await screen.findByRole("button", { name: /homeassistant/ })).textContent).toContain("Switched off after too many failed deliveries");
  });

  it("opens a webhook in a sheet to edit it, with its recent deliveries", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    expect(within(sheet).getByLabelText("URL")).toHaveProperty("value", "http://homeassistant.local:8123/api/webhook/x");
    expect(within(sheet).getByRole("switch", { name: "Active" })).toBeTruthy();
    const deliveries = await within(sheet).findByRole("list", { name: "Recent deliveries" });
    expect(deliveries.textContent).toContain("200 OK");
    expect(deliveries.textContent).toContain("500 Error");
  });

  it("says in words why a delivery did not arrive", async () => {
    const failed = (id: string, error: string) => makeDelivery({ id, status: "failed", httpStatus: null, error });
    mocks.getWebhook.mockResolvedValue({ webhook: makeWebhook(), deliveries: [failed("d1", "blocked_target"), failed("d2", "something_new")] });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const deliveries = await screen.findByRole("list", { name: "Recent deliveries" });
    expect(deliveries.textContent).toContain("Failed: address not allowed by this server");
    expect(deliveries.textContent).toContain("Failed: something_new");
  });

  it("offers to try again when the deliveries could not be loaded", async () => {
    mocks.getWebhook.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.click(await within(sheet).findByRole("button", { name: "Try again" }));
    expect(await within(sheet).findByRole("list", { name: "Recent deliveries" })).toBeTruthy();
  });

  it("adds a webhook in a sheet and shows the signing secret once in the same sheet", async () => {
    mocks.createWebhook.mockResolvedValue({ webhook: makeWebhook({ id: "w2" }), secret: "whsec_abc123" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "New webhook" }));
    const sheet = await screen.findByRole("dialog", { name: "New webhook" });
    fireEvent.change(within(sheet).getByLabelText("URL"), { target: { value: "http://localhost:9999/hook" } });
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Recipe created" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Add webhook" }));
    const secret = await screen.findByRole("dialog", { name: "Signing secret" });
    expect(secret.textContent).toContain("whsec_abc123");
    expect(secret.textContent).toContain("You won't see this secret again");
    expect(mocks.createWebhook).toHaveBeenCalledWith({ url: "http://localhost:9999/hook", events: ["recipe.created"], active: true });
    fireEvent.click(within(secret).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("asks for an address and an event before adding", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "New webhook" }));
    const sheet = await screen.findByRole("dialog", { name: "New webhook" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Add webhook" }));
    expect(await within(sheet).findByText("Enter the address of the receiver.")).toBeTruthy();
    fireEvent.change(within(sheet).getByLabelText("URL"), { target: { value: "http://localhost:9999/hook" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Add webhook" }));
    expect(await within(sheet).findByText("Choose at least one event.")).toBeTruthy();
    expect(mocks.createWebhook).not.toHaveBeenCalled();
  });

  it("sends a test and reports that it arrived", async () => {
    mocks.sendTestWebhook.mockResolvedValue(makeDelivery({ event: "ping" }));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Send test" }));
    await waitFor(() => expect(mocks.sendTestWebhook).toHaveBeenCalledWith("w1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("The test arrived (200)"));
  });

  it("saves only a changed address and closes the sheet", async () => {
    mocks.updateWebhook.mockResolvedValue(makeWebhook());
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.change(within(sheet).getByLabelText("URL"), { target: { value: "https://example.com/new" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateWebhook).toHaveBeenCalledWith("w1", { url: "https://example.com/new" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("does not save an edit without an address", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.change(within(sheet).getByLabelText("URL"), { target: { value: "" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    expect(await within(sheet).findByText("Enter the address of the receiver.")).toBeTruthy();
    expect(mocks.updateWebhook).not.toHaveBeenCalled();
  });

  it("closes the edit sheet without saving", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.updateWebhook).not.toHaveBeenCalled();
  });

  it("regenerates the secret and shows it once", async () => {
    mocks.regenerateWebhookSecret.mockResolvedValue({ webhook: makeWebhook(), secret: "whsec_new" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Regenerate secret" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Make a new secret?" });
    expect(mocks.regenerateWebhookSecret).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Regenerate secret" }));
    const secret = await screen.findByRole("dialog", { name: "Signing secret" });
    expect(secret.textContent).toContain("whsec_new");
    expect(screen.queryByRole("dialog", { name: "Edit webhook" })).toBeNull();
    fireEvent.click(within(secret).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("deletes a webhook after asking and closes the sheet", async () => {
    mocks.deleteWebhook.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    const sheet = await screen.findByRole("dialog", { name: "Edit webhook" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Delete webhook" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this webhook?" });
    expect(dialog.textContent).toContain("homeassistant");
    expect(mocks.deleteWebhook).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete webhook" }));
    await waitFor(() => expect(mocks.deleteWebhook).toHaveBeenCalledWith("w1"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("says so without webhooks", async () => {
    mocks.listWebhooks.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("You have no webhooks yet.")).toBeTruthy();
  });
});
