import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { makeSharedRecipe } from "@/test/shareFixtures";
import { SharedCook } from "./sharedCook";

const mocks = vi.hoisted(() => ({
  getSharedRecipe: vi.fn(),
  useCooked: vi.fn(),
  user: null as { id: string } | null,
}));

vi.mock("@/api/shareLinks", () => ({ getSharedRecipe: mocks.getSharedRecipe }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, isLoading: false }) }));
vi.mock("@/hooks/useUnitSystem", () => ({ useUnitSystem: () => "original" }));
vi.mock("@/hooks/useCooked", () => ({ useCooked: mocks.useCooked }));
vi.mock("../cook/cookSession/useWakeLock", () => ({ useWakeLock: () => ({ isSupported: false, isActive: false }) }));

const shared = makeSharedRecipe();

const renderCook = () => renderWithProviders(<SharedCook />, { route: "/s/tok/cook", path: "/s/:token/cook", otherRoutes: { "/s/:token": "Shared page" } });

const next = () => userEvent.click(screen.getByRole("button", { name: /^(Next step|Finish)$/ }));

describe("cook mode of a shared recipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.user = null;
    mocks.getSharedRecipe.mockResolvedValue(shared);
    mocks.useCooked.mockReturnValue({ events: [], cookedNow: vi.fn() });
  });

  it("cooks the recipe read through the token", async () => {
    renderCook();
    expect(await screen.findByRole("heading", { name: "Stone the plums." })).toBeTruthy();
    expect(mocks.getSharedRecipe).toHaveBeenCalledWith("tok");
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
  });

  it("shows the step pictures of the link", async () => {
    renderCook();
    await screen.findByText("Step 1 of 2");
    expect(document.querySelector("img")).toBeNull();
    await next();
    expect(document.querySelector("img")?.getAttribute("src")).toBe("/api/v1/shared/tok/images/steps/s2?v=1");
  });

  it("keeps the progress under the key of the shared page", async () => {
    renderCook();
    await screen.findByText("Step 1 of 2");
    await next();
    const stored = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => localStorage.getItem(key)?.includes("shared:tok")) ?? "") ?? "{}");
    expect(stored["shared:tok"].current).toBe(1);
  });

  it("closes to the steps of the shared page", async () => {
    renderCook();
    await screen.findByText("Step 1 of 2");
    await userEvent.click(screen.getByRole("button", { name: "Leave cooking mode" }));
    expect(await screen.findByText("Shared page")).toBeTruthy();
  });

  it("never logs or loads cooked entries, even for a signed-in viewer", async () => {
    mocks.user = { id: "u1" };
    renderCook();
    await screen.findByText("Step 1 of 2");
    await next();
    await next();
    expect(mocks.useCooked).toHaveBeenCalled();
    for (const call of mocks.useCooked.mock.calls) expect(call[1]).toBe(false);
    expect(screen.queryByRole("button", { name: "Cooked it" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("shows the dead-link state for a link that does not work", async () => {
    mocks.getSharedRecipe.mockRejectedValue(new ApiRequestError(404, "not_found", "This link does not work"));
    renderCook();
    expect(await screen.findByRole("heading", { name: "This link no longer works" })).toBeTruthy();
  });

  it("offers to try again when the server cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getSharedRecipe.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    renderCook();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
