import type { PublicInstance } from "@risu/shared/instance";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../../test/instanceFixtures";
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

vi.mock("../../../api/webhooks", () => ({
  listWebhooks: mocks.listWebhooks,
  getWebhook: mocks.getWebhook,
  createWebhook: mocks.createWebhook,
  updateWebhook: mocks.updateWebhook,
  deleteWebhook: mocks.deleteWebhook,
  regenerateWebhookSecret: mocks.regenerateWebhookSecret,
  sendTestWebhook: mocks.sendTestWebhook,
}));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const delivery = (overrides = {}) => ({
  id: "d1",
  event: "shopping_list.changed",
  status: "success",
  attempts: 1,
  httpStatus: 200,
  durationMs: 40,
  error: null,
  createdAt: new Date().toISOString(),
  finishedAt: new Date().toISOString(),
  ...overrides,
});
const hook = (overrides = {}) => ({
  id: "w1",
  url: "http://homeassistant.local:8123/api/webhook/x",
  events: ["shopping_list.changed"],
  active: true,
  disabledReason: null,
  consecutiveFailures: 0,
  lastDelivery: delivery(),
  createdAt: "2026-12-01T10:00:00.000Z",
  ...overrides,
});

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
    mocks.listWebhooks.mockResolvedValue([hook()]);
    mocks.getWebhook.mockResolvedValue({ webhook: hook(), deliveries: [delivery(), delivery({ id: "d2", status: "failed", httpStatus: 500 })] });
    mocks.instance = testInstance();
  });

  it("shows a hint instead of the webhooks when the server has them turned off", () => {
    mocks.instance = testInstance({ webhooksEnabled: false });
    renderPage();
    expect(screen.getByText("Your admin turned this off on this server.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
    expect(mocks.listWebhooks).not.toHaveBeenCalled();
  });

  it("lists the webhooks with their events and last delivery", async () => {
    renderPage();
    const card = await screen.findByRole("button", { name: "http://homeassistant.local:8123/api/webhook/x" });
    expect(card.textContent).toContain("Shopping list changed");
    expect(card.textContent).toContain("200 OK");
  });

  it("marks a webhook that was switched off after failures", async () => {
    mocks.listWebhooks.mockResolvedValue([hook({ active: false, disabledReason: "failures" })]);
    renderPage();
    expect((await screen.findByRole("button", { name: /homeassistant/ })).textContent).toContain("Switched off after too many failed deliveries");
  });

  it("opens a webhook to edit it, with its recent deliveries", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    expect(await screen.findByLabelText("URL")).toHaveProperty("value", "http://homeassistant.local:8123/api/webhook/x");
    const deliveries = await screen.findByRole("list", { name: "Recent deliveries" });
    expect(deliveries.textContent).toContain("200 OK");
    expect(deliveries.textContent).toContain("500 Error");
  });

  it("adds a webhook and shows the signing secret once", async () => {
    mocks.createWebhook.mockResolvedValue({ webhook: hook({ id: "w2" }), secret: "whsec_abc123" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Add webhook" }));
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "http://localhost:9999/hook" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Recipe created" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Add webhook" }).at(-1) as HTMLElement);
    const secret = await screen.findByRole("region", { name: "Signing secret" });
    expect(secret.textContent).toContain("whsec_abc123");
    expect(mocks.createWebhook).toHaveBeenCalledWith({ url: "http://localhost:9999/hook", events: ["recipe.created"], active: true });
  });

  it("asks for an address and an event before adding", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Add webhook" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Add webhook" }).at(-1) as HTMLElement);
    expect(await screen.findByText("Enter the address of the receiver.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "http://localhost:9999/hook" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add webhook" }).at(-1) as HTMLElement);
    expect(await screen.findByText("Choose at least one event.")).toBeTruthy();
    expect(mocks.createWebhook).not.toHaveBeenCalled();
  });

  it("sends a test and reports that it arrived", async () => {
    mocks.sendTestWebhook.mockResolvedValue(delivery({ event: "ping" }));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Send test" }));
    await waitFor(() => expect(mocks.sendTestWebhook).toHaveBeenCalledWith("w1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("The test arrived (200)"));
  });

  it("saves only a changed address", async () => {
    mocks.updateWebhook.mockResolvedValue(hook());
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    fireEvent.change(await screen.findByLabelText("URL"), { target: { value: "https://example.com/new" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateWebhook).toHaveBeenCalledWith("w1", { url: "https://example.com/new" }));
  });

  it("regenerates the secret and shows it once", async () => {
    mocks.regenerateWebhookSecret.mockResolvedValue({ webhook: hook(), secret: "whsec_new" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Regenerate secret" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Make a new secret?" });
    expect(mocks.regenerateWebhookSecret).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Regenerate secret" }));
    expect((await screen.findByRole("region", { name: "Signing secret" })).textContent).toContain("whsec_new");
  });

  it("deletes a webhook after asking and closes the form", async () => {
    mocks.deleteWebhook.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /homeassistant/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete webhook" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this webhook?" });
    expect(dialog.textContent).toContain("homeassistant");
    expect(mocks.deleteWebhook).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete webhook" }));
    await waitFor(() => expect(mocks.deleteWebhook).toHaveBeenCalledWith("w1"));
    await waitFor(() => expect(screen.queryByLabelText("URL")).toBeNull());
  });

  it("says so without webhooks", async () => {
    mocks.listWebhooks.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("You have no webhooks yet.")).toBeTruthy();
  });
});
