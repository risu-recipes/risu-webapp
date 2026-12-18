import type { SharedRecipe as SharedRecipeData } from "@risu/shared/share";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { SharedRecipe } from "./sharedRecipe";

const mocks = vi.hoisted(() => ({ getSharedRecipe: vi.fn() }));

vi.mock("../../api/shareLinks", () => ({ getSharedRecipe: mocks.getSharedRecipe }));
vi.mock("../../hooks/useUnitSystem", () => ({ useUnitSystem: () => "original" }));

const shared: SharedRecipeData = {
  title: "Plum cake",
  description: "Sweet and juicy",
  language: "en",
  difficulty: 2,
  prepTime: 600,
  cookingTime: 1800,
  amountsTo: { amount: 8, unit: "slices" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Plums", amount: 500, unit: "g" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Bake it.", ingredientRefs: [] }] }],
  note: "",
  sources: [],
  owner: { displayName: "Jan" },
  totalTime: 2400,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  coverUrl: "/api/v1/shared/tok/images/cover?v=1",
  coverThumbUrl: "/api/v1/shared/tok/images/cover-thumb?v=1",
  stepPictureUrls: { s1: "/api/v1/shared/tok/images/steps/s1?v=1" },
};

const renderPage = (path = "/s/tok") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/s/:token" element={<SharedRecipe />} />
      </Routes>
    </MemoryRouter>
  );

describe("shared recipe page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.clear();
    mocks.getSharedRecipe.mockResolvedValue(shared);
  });

  it("shows the recipe read-only with the owner's name and no rating", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Plum cake" })).toBeTruthy();
    expect(mocks.getSharedRecipe).toHaveBeenCalledWith("tok");
    expect(screen.getByText("Shared by Jan")).toBeTruthy();
    expect(screen.getByText("Sweet and juicy")).toBeTruthy();
    expect(screen.getByText("Plums")).toBeTruthy();
    expect(screen.queryByText("Rating")).toBeNull();
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });

  it("loads the cover and the step pictures through the link", async () => {
    renderPage();
    const cover = await screen.findByRole("img", { name: "Plum cake" });
    expect(cover.getAttribute("src")).toBe("/api/v1/shared/tok/images/cover?v=1");
    expect(document.querySelector("img[src=\"/api/v1/shared/tok/images/steps/s1?v=1\"]")).not.toBeNull();
  });

  it("shows the single dead-link state for a link that does not work", async () => {
    mocks.getSharedRecipe.mockRejectedValue(new ApiRequestError(404, "not_found", "This link does not work"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "This link no longer works" })).toBeTruthy();
    expect(screen.queryByText("Plum cake")).toBeNull();
  });

  it("offers to try again when the server cannot be reached", async () => {
    mocks.getSharedRecipe.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    renderPage();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
