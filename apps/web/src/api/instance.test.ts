import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveFirstSettings, setupInstance } from "./instance";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("instance api", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates the first account and returns its user", async () => {
    mocks.request.mockResolvedValue({ user: { id: "u1" } });
    expect(await setupInstance({ email: "a@b.c", password: "password1" })).toEqual({ id: "u1" });
    expect(mocks.request).toHaveBeenCalledWith("/setup", { method: "POST", body: { email: "a@b.c", password: "password1" } });
  });

  it("saves the name and language the new admin chose", async () => {
    mocks.request.mockResolvedValue({});
    await saveFirstSettings({ instanceName: "Kitchen", defaultLanguage: "de" });
    expect(mocks.request).toHaveBeenCalledWith("/admin/settings", {
      method: "PATCH",
      body: { instanceName: "Kitchen", defaultLanguage: "de" },
    });
  });
});
