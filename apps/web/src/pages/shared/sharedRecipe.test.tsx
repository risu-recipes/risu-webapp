import type { SharedRecipe as SharedRecipeData } from "@risu/shared/share";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { PRINT_REQUEST_EVENT } from "../recipe/print/printRequest";
import { SharedRecipe } from "./sharedRecipe";

const mocks = vi.hoisted(() => ({ getSharedRecipe: vi.fn(), auth: { user: null as { id: string } | null, isLoading: false } }));

vi.mock("../../api/shareLinks", () => ({ getSharedRecipe: mocks.getSharedRecipe }));
vi.mock("../../contexts/authContext", () => ({ useAuth: () => mocks.auth }));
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
  ingredientFoods: {},
  nutrition: { per: "unit", values: { kcal: 30, protein: 0.4, fat: 0.2, saturatedFat: 0, carbs: 7, sugar: 6, fibre: 0.9, salt: 0 }, counted: 1, total: 1 },
};

const renderPage = (path = "/s/tok") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/s/:token" element={<SharedRecipe />} />
        <Route path="/s/:token/cook" element={<p>Cook page</p>} />
        <Route path="/" element={<p>Home page</p>} />
      </Routes>
    </MemoryRouter>
  );

/** The buttons on the photo, next to the "Shared by" chip */
const photoBar = () => screen.getByText("Shared by Jan").closest("div")!;

describe("shared recipe page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.clear();
    mocks.auth = { user: null, isLoading: false };
    mocks.getSharedRecipe.mockResolvedValue(shared);
  });

  it("shows the recipe's skeleton until the link is read", async () => {
    mocks.getSharedRecipe.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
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

  it("shows the nutrition estimate for one of what the recipe makes", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Nutrition for 1 of 8 slices" })).toBeTruthy();
    expect(screen.getByText("About 30 kcal")).toBeTruthy();
  });

  it("prints from a button on the photo, for visitors and signed-in users", async () => {
    const onPrint = vi.fn();
    window.addEventListener(PRINT_REQUEST_EVENT, onPrint);
    try {
      renderPage();
      await screen.findByRole("heading", { name: "Plum cake" });
      fireEvent.click(within(photoBar()).getByRole("button", { name: "Print" }));
      expect(onPrint).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(PRINT_REQUEST_EVENT, onPrint);
    }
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

  it("offers visitors the login, which brings them back to the link", async () => {
    renderPage();
    const login = await screen.findByRole("link", { name: "Log in" });
    expect(login.getAttribute("href")).toBe("/login?returnTo=%2Fs%2Ftok");
    expect(within(photoBar()).queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("gives signed-in users a way back into the app instead of the login", async () => {
    mocks.auth = { user: { id: "u1" }, isLoading: false };
    renderPage();
    await screen.findByRole("heading", { name: "Plum cake" });
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    fireEvent.click(within(photoBar()).getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Home page")).toBeTruthy();
  });

  it("starts cook mode of the link", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Start cooking" }));
    expect(await screen.findByText("Cook page")).toBeTruthy();
  });

  it("offers to continue on the steps tab", async () => {
    renderPage("/s/tok?tab=steps");
    expect(await screen.findByRole("button", { name: "Continue in cooking mode" })).toBeTruthy();
  });
});
