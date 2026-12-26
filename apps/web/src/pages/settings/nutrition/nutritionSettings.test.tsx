import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import type { PublicUser } from "@risu/shared/user";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetNutritionProfileCache } from "@/hooks/useNutritionProfile";
import { renderWithProviders } from "@/test/renderWithProviders";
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

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, refresh: mocks.refresh }) }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: null, isLoading: false, isError: false }) }));
vi.mock("@/api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("@/api/nutritionProfile", () => ({
  getNutritionProfile: mocks.getNutritionProfile,
  saveNutritionProfile: mocks.saveNutritionProfile,
  removeNutritionProfile: mocks.removeNutritionProfile,
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const profile: NutritionProfile = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goalPercent: 0, ownKcal: null, updatedAt: "2026-12-22T10:00:00.000Z" };

const renderPage = () => renderWithProviders(<NutritionSettings />, { route: "/settings/nutrition", path: "/settings/nutrition", otherRoutes: { "/settings": "Settings page" } });

async function chooseActivity(level: RegExp) {
  await userEvent.click(screen.getByRole("option", { name: /^Activity/ }));
  await userEvent.click(within(await screen.findByRole("dialog", { name: "How active are you?" })).getByRole("option", { name: level }));
}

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

  it("hides the daily needs and the save bar while nutrition is off, and keeps what was typed", async () => {
    // The account answers with what was saved, as the real one does after a refresh
    const Page = () => {
      const [showNutrition, setShowNutrition] = useState(true);
      mocks.user = { ...mocks.user, showNutrition };
      mocks.updatePreferences.mockImplementation(async (patch: { showNutrition: boolean }) => setShowNutrition(patch.showNutrition));
      return <NutritionSettings />;
    };
    renderWithProviders(<Page />);
    await screen.findByRole("textbox", { name: "Born in" });
    await fill("Weight", "78");
    fireEvent.click(screen.getByRole("switch", { name: "Show nutrition" }));
    await waitFor(() => expect(screen.queryByText("Your daily needs")).toBeNull());
    expect(screen.queryByRole("textbox", { name: "Weight" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(mocks.removeNutritionProfile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("switch", { name: "Show nutrition" }));
    expect(((await screen.findByRole("textbox", { name: "Weight" })) as HTMLInputElement).value).toBe("78");
  });

  it("works out the day as the details are filled in, and saves them", async () => {
    const { router } = renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    expect(screen.getByText("Fill in your details to see your day")).toBeTruthy();
    // Keeping the weight is chosen to start with, in the middle of the slider
    const goal = screen.getByRole("slider", { name: "Goal" });
    expect((goal as HTMLInputElement).value).toBe("0");
    expect(goal.getAttribute("aria-valuetext")).toBe("Keep weight");
    await userEvent.click(screen.getByRole("radio", { name: "Male" }));
    await fill("Born in", "1992");
    await fill("Height", "180");
    await fill("Weight", "78");
    expect(screen.getByRole("option", { name: /^Activity/ }).textContent).toContain("Choose");
    await chooseActivity(/^A bit active/);
    expect(await screen.findByText("About 2,390 kcal")).toBeTruthy();
    expect(screen.getByRole("option", { name: /^Activity/ }).textContent).toContain("A bit active");
    fireEvent.change(goal, { target: { value: "-10" } });
    expect(await screen.findByText("About 2,150 kcal")).toBeTruthy();
    expect(goal.getAttribute("aria-valuetext")).toBe("Lose a little, 10% less");

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goalPercent: -10, ownKcal: null }));
    expect(mocks.toast.success).toHaveBeenCalledWith("Saved your daily needs");
    await waitFor(() => expect(router.state.location.pathname).toBe("/settings"));
  });

  it("moves the goal in five steps of 10% and says what each one does", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderPage();
    await screen.findByText("About 2,390 kcal");
    const goal = screen.getByRole("slider", { name: "Goal" });
    expect(goal.getAttribute("min")).toBe("-20");
    expect(goal.getAttribute("max")).toBe("20");
    expect(goal.getAttribute("step")).toBe("10");
    // Under the track: the ends and the middle
    expect(screen.getByText("Lose")).toBeTruthy();
    expect(screen.getByText("Keep")).toBeTruthy();
    expect(screen.getByText("Gain")).toBeTruthy();
    for (const [value, kcal, text] of [
      ["-20", "1,910", "Lose more, 20% less"],
      ["10", "2,630", "Gain a little, 10% more"],
      ["20", "2,870", "Gain more, 20% more"],
    ]) {
      fireEvent.change(goal, { target: { value } });
      expect(await screen.findByText(`About ${kcal} kcal`)).toBeTruthy();
      expect(goal.getAttribute("aria-valuetext")).toBe(text);
    }
    // The step beside the label, its change muted
    const output = document.querySelector(".goal-slider .slider__output")!;
    expect(output.textContent).toBe("Gain more · 20% more");
    expect(output.querySelector(".goal-slider__change")?.textContent).toBe("· 20% more");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith(expect.objectContaining({ goalPercent: 20, ownKcal: null })));
  });

  it("fills in a saved goal", async () => {
    mocks.getNutritionProfile.mockResolvedValue({ ...profile, goalPercent: -20 });
    renderPage();
    await screen.findByText("About 1,910 kcal");
    expect((screen.getByRole("slider", { name: "Goal" }) as HTMLInputElement).value).toBe("-20");
    expect(document.querySelector(".goal-slider .slider__output")!.textContent).toBe("Lose more · 20% less");
    await userEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    const dialog = await screen.findByRole("dialog");
    const day = within(dialog).getByRole("list", { name: "Your day" });
    expect(within(day).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Resting energyMifflin-St Jeor (male), 34 years, 180 cm, 78 kg1,740 kcal",
      "ActivityA bit active× 1.375",
      "GoalLose more− 20%",
      "Your dayabout 1,910 kcal",
    ]);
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
    await chooseActivity(/^Mostly sitting/);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: "female", birthYear: 1990, heightCm: 168, weightKg: 63.5, activity: "sitting", goalPercent: 0, ownKcal: null }));
  });

  it("starts with the details, and shows only the daily calories for an own number", async () => {
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    expect(screen.getByText("Work out your day")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "From my details" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("switch", { name: /Use my own number/ })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "My own number" }));
    expect(field("Daily calories")).toBeTruthy();
    expect(screen.getByText("For example from your doctor or dietitian.")).toBeTruthy();
    expect(screen.getByText("Enter your daily calories to see your day")).toBeTruthy();
    for (const name of ["Born in", "Height", "Weight"]) expect(screen.queryByRole("textbox", { name })).toBeNull();
    expect(screen.queryByRole("slider", { name: "Goal" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Male" })).toBeNull();
  });

  it("saves an own number without the body details", async () => {
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    await fill("Weight", "78");
    await userEvent.click(screen.getByRole("radio", { name: "My own number" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter your daily calories")).toBeTruthy();
    await fill("Daily calories", "2200");
    // The own number counts as it is
    expect(await screen.findByText("2,200 kcal")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2200 }));
  });

  it("keeps what was typed in the other way until saving", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderPage();
    await screen.findByText("About 2,390 kcal");
    fireEvent.change(screen.getByRole("slider", { name: "Goal" }), { target: { value: "-10" } });
    await fill("Weight", "80");
    await userEvent.click(screen.getByRole("radio", { name: "My own number" }));
    await fill("Daily calories", "1800");
    await userEvent.click(screen.getByRole("radio", { name: "From my details" }));
    expect((field("Weight") as HTMLInputElement).value).toBe("80");
    expect((screen.getByRole("slider", { name: "Goal" }) as HTMLInputElement).value).toBe("-10");
    await userEvent.click(screen.getByRole("radio", { name: "My own number" }));
    expect((field("Daily calories") as HTMLInputElement).value).toBe("1800");
    await userEvent.click(screen.getByRole("radio", { name: "From my details" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    // Saved from the details, so without the own number
    await waitFor(() => expect(mocks.saveNutritionProfile).toHaveBeenCalledWith({ formula: "male", birthYear: 1992, heightCm: 180, weightKg: 80, activity: "light", goalPercent: -10, ownKcal: null }));
  });

  it("opens a saved own number in its way", async () => {
    mocks.getNutritionProfile.mockResolvedValue({ ...profile, formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2000 });
    renderPage();
    expect(((await screen.findByRole("textbox", { name: "Daily calories" })) as HTMLInputElement).value).toBe("2000");
    expect(screen.getByRole("radio", { name: "My own number" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("2,000 kcal")).toBeTruthy();
    // The details start empty, with the goal in the middle
    await userEvent.click(screen.getByRole("radio", { name: "From my details" }));
    expect((field("Born in") as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("slider", { name: "Goal" }) as HTMLInputElement).value).toBe("0");
  });

  it("forgets the errors of a way when switching to the other", async () => {
    renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter your height")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "My own number" }));
    await userEvent.click(screen.getByRole("radio", { name: "From my details" }));
    expect(screen.queryByText("Enter your height")).toBeNull();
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
    await userEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Mifflin-St Jeor (male), 34 years, 180 cm, 78 kg");
    expect(dialog.textContent).not.toContain("This recipe");
    expect(within(dialog).queryByRole("button", { name: "Edit daily needs" })).toBeNull();
  });

  it("lets the person try again when the details could not be loaded", async () => {
    mocks.getNutritionProfile.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(null);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /Try again/ }));
    expect(await screen.findByRole("textbox", { name: "Born in" })).toBeTruthy();
  });

  it("asks before it is left with changes, also with nutrition turned off meanwhile", async () => {
    const { router } = renderPage();
    await screen.findByRole("textbox", { name: "Born in" });
    await fill("Born in", "1990");
    await act(() => router.navigate("/settings"));
    const question = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    await userEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    mocks.user = { ...mocks.user, showNutrition: false };
    await act(() => router.navigate("/settings"));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("Settings page")).toBeTruthy();
  });
});
