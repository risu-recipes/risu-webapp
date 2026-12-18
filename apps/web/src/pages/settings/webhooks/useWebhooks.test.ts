import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWebhooks } from "./useWebhooks";

const mocks = vi.hoisted(() => ({
  listWebhooks: vi.fn(),
  getWebhook: vi.fn(),
  createWebhook: vi.fn(),
  updateWebhook: vi.fn(),
  deleteWebhook: vi.fn(),
  regenerateWebhookSecret: vi.fn(),
  sendTestWebhook: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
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
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const hook = { id: "w1", url: "http://localhost/h", events: ["recipe.created"], active: true, disabledReason: null, consecutiveFailures: 0, lastDelivery: null, createdAt: "2026-12-16T10:00:00.000Z" };
const draft = { url: " http://localhost/h ", events: ["recipe.created" as const], active: true };

describe("useWebhooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listWebhooks.mockResolvedValue([hook]);
    mocks.getWebhook.mockResolvedValue({ webhook: hook, deliveries: [] });
  });

  it("lists the webhooks and loads the selected one with its deliveries", async () => {
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toEqual([hook]));
    expect(mocks.getWebhook).not.toHaveBeenCalled();
    act(() => result.current.select("w1"));
    await waitFor(() => expect(result.current.detail?.webhook.id).toBe("w1"));
  });

  it("creates a webhook, keeps its secret to show once and selects it", async () => {
    mocks.createWebhook.mockResolvedValue({ webhook: hook, secret: "whsec_1" });
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    await act(() => result.current.create(draft));
    expect(mocks.createWebhook).toHaveBeenCalledWith({ url: "http://localhost/h", events: ["recipe.created"], active: true });
    expect(result.current.secret).toBe("whsec_1");
    expect(result.current.selected).toBe("w1");
    act(() => result.current.dismissSecret());
    expect(result.current.secret).toBeNull();
  });

  it("drops the secret when another webhook is opened or a new one started", async () => {
    mocks.createWebhook.mockResolvedValue({ webhook: hook, secret: "whsec_1" });
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    await act(() => result.current.create(draft));
    act(() => result.current.select("w1"));
    expect(result.current.secret).toBe("whsec_1");
    act(() => result.current.select("w2"));
    expect(result.current.secret).toBeNull();

    mocks.regenerateWebhookSecret.mockResolvedValue({ webhook: hook, secret: "whsec_2" });
    await act(() => result.current.regenerate("w1"));
    expect(result.current.secret).toBe("whsec_2");
    act(() => result.current.select("new"));
    expect(result.current.secret).toBeNull();
  });

  it("drops the secret when its webhook is removed", async () => {
    mocks.regenerateWebhookSecret.mockResolvedValue({ webhook: hook, secret: "whsec_2" });
    mocks.deleteWebhook.mockResolvedValue(undefined);
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    act(() => result.current.select("w1"));
    await act(() => result.current.regenerate("w1"));
    expect(result.current.secret).toBe("whsec_2");
    await act(() => result.current.remove("w1"));
    expect(result.current.secret).toBeNull();
  });

  it("saves only what changed and does nothing when nothing did", async () => {
    mocks.updateWebhook.mockResolvedValue(hook);
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    await act(() => result.current.save(hook as never, { ...draft, url: "http://localhost/h" }));
    expect(mocks.updateWebhook).not.toHaveBeenCalled();
    await act(() => result.current.save(hook as never, { ...draft, active: false }));
    expect(mocks.updateWebhook).toHaveBeenCalledWith("w1", { active: false });
  });

  it("deletes the webhook and closes the form", async () => {
    mocks.deleteWebhook.mockResolvedValue(undefined);
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    act(() => result.current.select("w1"));
    await act(() => result.current.remove("w1"));
    expect(mocks.deleteWebhook).toHaveBeenCalledWith("w1");
    expect(result.current.selected).toBeNull();
  });

  it("shows the new secret after regenerating it", async () => {
    mocks.regenerateWebhookSecret.mockResolvedValue({ webhook: hook, secret: "whsec_2" });
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    await act(() => result.current.regenerate("w1"));
    expect(result.current.secret).toBe("whsec_2");
  });

  it("tells whether the test delivery arrived and lists again", async () => {
    mocks.sendTestWebhook.mockResolvedValueOnce({ status: "success", httpStatus: 200, error: null });
    const { result } = renderHook(() => useWebhooks());
    await waitFor(() => expect(result.current.webhooks).toBeDefined());
    await act(() => result.current.test("w1"));
    expect(mocks.toast.success).toHaveBeenCalled();
    await waitFor(() => expect(mocks.listWebhooks).toHaveBeenCalledTimes(2));

    mocks.sendTestWebhook.mockResolvedValueOnce({ status: "failed", httpStatus: null, error: "timeout" });
    await act(() => result.current.test("w1"));
    expect(mocks.toast.danger).toHaveBeenCalled();
  });
});
