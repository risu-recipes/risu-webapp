import type { AdminAi as AdminAiData } from "@risu/shared/ai";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { AdminAi } from "./adminAi";

const mocks = vi.hoisted(() => ({
  getAdminAi: vi.fn(),
  saveAdminAi: vi.fn(),
  listAiModels: vi.fn(),
  removeAdminAi: vi.fn(),
  listUsers: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/ai", () => ({ getAi: vi.fn(), getAdminAi: mocks.getAdminAi, saveAdminAi: mocks.saveAdminAi, listAiModels: mocks.listAiModels, removeAdminAi: mocks.removeAdminAi }));
vi.mock("@/api/admin", () => ({ listUsers: mocks.listUsers }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const off: AdminAiData = { setup: null, access: "everyone", people: [], monthlyLimit: 100, usage: [] };
const on: AdminAiData = {
  ...off,
  setup: { provider: "openai", hasKey: true, address: null, model: "gpt-1", readsImages: true, enabled: true },
  usage: [{ id: "u1", name: "Ada", requests: 38 }],
};

const renderPage = async () => {
  const view = renderWithProviders(<AdminAi />, { route: "/admin/ai", path: "/admin/ai", otherRoutes: { "/admin": "Admin" } });
  await screen.findByLabelText("API key");
  return view;
};
const select = (label: string) => screen.getByRole<HTMLButtonElement>("button", { name: new RegExp(`${label}$`) });
const choose = async (label: string, option: string) => {
  await waitFor(() => expect(select(label).disabled).toBe(false));
  await userEvent.click(select(label));
  await userEvent.click(await screen.findByRole("option", { name: option }));
};
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

describe("admin AI assistant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getAdminAi.mockResolvedValue(off);
    mocks.listAiModels.mockResolvedValue([{ id: "gpt-1", name: "GPT 1" }, { id: "gpt-2", name: "GPT 2" }]);
    mocks.saveAdminAi.mockResolvedValue(on);
  });

  it("asks for the key first, then offers its models, and turns AI on", async () => {
    await renderPage();
    expect(select("Model").textContent).toContain("Add a key first");
    expect(button("Test and turn on").disabled).toBe(true);
    expect(mocks.listAiModels).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("API key"), "sk-1");
    await choose("Model", "GPT 2");
    expect(mocks.listAiModels).toHaveBeenCalledExactlyOnceWith({ provider: "openai", apiKey: "sk-1" });
    await userEvent.click(button("Test and turn on"));
    expect(mocks.saveAdminAi).toHaveBeenCalledWith({ provider: "openai", apiKey: "sk-1", model: "gpt-2", enabled: true, access: "everyone", userIds: [], monthlyLimit: 100 });
    expect(await screen.findByRole("button", { name: "Save" })).toBeTruthy();
    expect(mocks.toast.success).toHaveBeenCalledWith("AI is turned on");
    expect(screen.getByLabelText<HTMLInputElement>("API key").value).toBe("");
  });

  it("shows a refused key at its field", async () => {
    mocks.listAiModels.mockRejectedValue(new ApiRequestError(422, "ai_key_refused", "x"));
    await renderPage();
    await userEvent.type(screen.getByLabelText("API key"), "wrong");
    expect(await screen.findByText("The AI provider refuses the API key.")).toBeTruthy();
    expect(screen.getByLabelText("API key").getAttribute("aria-invalid")).toBe("true");
  });

  it("asks for the address of an own server, with the key left out", async () => {
    await renderPage();
    await choose("Provider", "Own address");
    expect(select("Model").textContent).toContain("Add the address first");
    await userEvent.type(screen.getByLabelText("Address"), "http://ollama:11434/v1");
    await choose("Model", "GPT 1");
    expect(mocks.listAiModels).toHaveBeenLastCalledWith({ provider: "custom", address: "http://ollama:11434/v1" });
  });

  it("shows what is set and used, and saves a changed limit", async () => {
    mocks.getAdminAi.mockResolvedValue(on);
    await renderPage();
    expect(within(screen.getByText("Ada").closest("li")!).getByText("38")).toBeTruthy();
    await waitFor(() => expect(select("Model").textContent).toContain("GPT 1"));
    expect(button("Save").disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: /Increase/ }));
    await userEvent.click(button("Save"));
    expect(mocks.saveAdminAi).toHaveBeenCalledWith(expect.objectContaining({ provider: "openai", model: "gpt-1", monthlyLimit: 101 }));
  });

  it("cannot be saved while the stored key is lost and none is entered", async () => {
    mocks.getAdminAi.mockResolvedValue({ ...on, setup: { ...on.setup!, hasKey: false } });
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: /Increase/ }));
    expect(button("Save").disabled).toBe(true);
    await userEvent.type(screen.getByLabelText("API key"), "sk-2");
    expect(button("Save").disabled).toBe(false);
  });

  it("lets only selected people use it", async () => {
    mocks.getAdminAi.mockResolvedValue(on);
    mocks.listUsers.mockResolvedValue({ items: [{ id: "u1", name: "ada", displayName: "Ada" }, { id: "u2", name: "ben", displayName: null }], total: 2 });
    await renderPage();
    await userEvent.click(screen.getByRole("radio", { name: "Selected people" }));
    expect(screen.getByText("Nobody yet")).toBeTruthy();
    await userEvent.click(button("Choose people"));
    await userEvent.click(await screen.findByRole("checkbox", { name: "ben" }));
    await userEvent.click(button("Done"));
    expect(screen.getByText("ben")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(button("Save"));
    expect(mocks.saveAdminAi).toHaveBeenCalledWith(expect.objectContaining({ access: "selected", userIds: ["u2"] }));
  });

  it("says that a model cannot read images", async () => {
    mocks.getAdminAi.mockResolvedValue({ ...on, setup: { ...on.setup!, readsImages: false } });
    await renderPage();
    expect(screen.getByText("This model can't read images, so it only takes texts and links.")).toBeTruthy();
  });

  it("removes the key after asking", async () => {
    mocks.getAdminAi.mockResolvedValueOnce(on).mockResolvedValue(off);
    mocks.removeAdminAi.mockResolvedValue(undefined);
    await renderPage();
    await userEvent.click(button("Remove key"));
    expect(mocks.removeAdminAi).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("button", { name: "Test and turn on" })).toBeTruthy();
    expect(mocks.toast.success).toHaveBeenCalledWith("Key removed");
  });
});
