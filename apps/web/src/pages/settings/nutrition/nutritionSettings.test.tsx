import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import type { PublicUser } from "@risu/shared/user";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetNutritionProfileCache } from "../../../hooks/useNutritionProfile";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { NutritionSettings } from "./nutritionSettings";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  refresh: vi.fn(),
  updatePreferences: vi.fn(),
  getNutritionProfile: vi.fn(),
  saveNutritionProfile: vi.fn(),
  removeNutritionProfile: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, refresh: mocks.refresh }) }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: null, isLoading: false, isError: false }) }));
vi.mock("../../../api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("../../../api/nutritionProfile", () => ({
  getNutritionProfile: mocks.getNutritionProfile,
  saveNutritionProfile: mocks.saveNutritionProfile,
  removeNutritionProfile: mocks.removeNutritionProfile,
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const profile: NutritionProfile = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goal: "keep", ownKcal: null, updatedAt: "2026-12-22T10:00:00.000Z" };

const renderPage = () => renderWithProviders(<NutritionSettings />, { route: "/settings/nutrition", path: "/settings/nutrition", otherRoutes: { "/settings": "Settings page" } });

const field = (name: string) => screen.getByRole("textbox", { name });

async function fill(name: string, value: string) {
  const input = field(name);
  await userEvent.clear(input);
  await userEvent.type(input, value);
  await userEvent.tab();
}

describe("nutrition settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    resetNutritionProfileCache();
    mocks.user = { id: "u1", showNutrition: true, units: "metric" };
    mocks.getNutritionProfile.mockResolvedValue(null);
    mocks.saveNutritionProfile.mockImplementation(async (input) => ({ ...input, updatedAt: "2026-12-22T12:00:00.000Z" }));
    mocks.removeNutritionProfile.mockResolvedValue(undefined);
    mocks.updatePreferences.mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("turns nutrition off and on with the account", async () => {
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    const toggle = screen.getByRole("switch", { name: "Show nutrition" });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    fireEvent.click(toggle);
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ showNutrition: false }));
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("works out the day as the details are filled in, and saves them", async () => {
    const { router } = renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    expect(screen.getByText("Fill in your details to see your day")).toBeTruthy();
    // Keeping the weight is chosen to start with
    expect(screen.getByRole("radio", { name: "Keep weight" }).getAttribute("aria-checked")).toBe("true");
    await userEvent.click(screen.getByRole("radio", { name: "Male" }));
    await fill("Born in", "1992");
    await fill("Height", "180");
    await fill("Weight", "78");
    await userEvent.click(screen.getByRole("radio", { name: /A bit active/ }));
    expect(await screen.findByText("About 2,390 kcal")).toBeTruthy();
    expect(screen.getByText("Resting 1,740 kcal × 1.375 for activity")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "Lose a little" }));
    expect(await screen.findByText("About 2,150 kcal")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goal: "lose", ownKcal: null }));
    expect(mocks.toast.success).toHaveBeenCalledWith("Saved your daily needs");
    await waitFor(() => expect(router.state.location.pathname).toBe("/settings"));
  });

  it("says what is missing or out of range instead of saving", async () => {
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    await fill("Born in", "2015");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Choose a formula")).toBeTruthy();
    expect(screen.getByText("Adults only: 1916 to 2008")).toBeTruthy();
    expect(screen.getByText("Enter your height")).toBeTruthy();
    expect(screen.getByText("Enter your weight")).toBeTruthy();
    expect(screen.getByText("Choose how active you are")).toBeTruthy();
    expect(mocks.saveNutritionProfile).not.toHaveBeenCalled();
    // A change clears the error of its field
    await fill("Height", "180");
    expect(screen.queryByText("Enter your height")).toBeNull();
    expect(screen.getByText("Enter your weight")).toBeTruthy();
  });

  it("takes feet, inches and pounds with imperial units and saves centimetres and kilograms", async () => {
    mocks.user = { id: "u1", showNutrition: true, units: "imperial" };
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    await userEvent.click(screen.getByRole("radio", { name: "Female" }));
    await fill("Born in", "1990");
    await fill("Feet", "5");
    await fill("Inches", "6");
    await fill("Weight", "140");
    await userEvent.click(screen.getByRole("radio", { name: /Mostly sitting/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: "female", birthYear: 1990, heightCm: 168, weightKg: 63.5, activity: "sitting", goal: "keep", ownKcal: null }));
  });

  it("saves an own number without the body details", async () => {
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    await userEvent.click(screen.getByRole("switch", { name: /Use my own number/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter your daily calories")).toBeTruthy();
    await fill("Daily calories", "2200");
    expect(await screen.findByText("About 2,200 kcal")).toBeTruthy();
    expect(screen.getByText("Your own number")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goal: "keep", ownKcal: 2200 }));
  });

  it("stays on the page when saving fails", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    mocks.saveNutritionProfile.mockRejectedValue(new Error("offline"));
    const { router } = renderPage();
    await screen.findByText("About 2,390 kcal");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(router.state.location.pathname).toBe("/settings/nutrition");
  });

  it("fills in the saved details and removes them after asking", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderPage();
    expect(((await screen.findByRole("textbox", { name: "Born in" })) as HTMLInputElement).value).toBe("1992");
    expect((field("Height") as HTMLInputElement).value).toBe("180");
    expect(screen.getByText("About 2,390 kcal")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove my details" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Recipes then compare with a 2,000 kcal day again.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.removeNutritionProfile).toHaveBeenCalled());
    expect(mocks.toast.success).toHaveBeenCalledWith("Removed your details");
    await waitFor(() => expect((field("Born in") as HTMLInputElement).value).toBe(""));
    expect(screen.queryByRole("button", { name: "Remove my details" })).toBeNull();
  });

  it("explains how the day is worked out, without a way back to this page", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderPage();
    await screen.findByText("About 2,390 kcal");
    await userEvent.click(screen.getByRole("button", { name: "How it works" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Male formula, 34 years, 180 cm, 78 kg");
    expect(dialog.textContent).not.toContain("This recipe");
    expect(within(dialog).queryByRole("button", { name: "Edit daily needs" })).toBeNull();
  });

  it("lets the person try again when the details could not be loaded", async () => {
    mocks.getNutritionProfile.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(null);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /Try again/ }));
    expect(await screen.findByRole("textbox", { name: "Born in" })).toBeTruthy();
  });
});
