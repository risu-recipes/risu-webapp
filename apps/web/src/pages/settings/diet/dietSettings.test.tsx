import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/renderWithProviders";
import { DietSettings } from "./dietSettings";

const mocks = vi.hoisted(() => ({
  getDietaryNeeds: vi.fn(),
  saveDietaryNeeds: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: null, isLoading: false, isError: false }) }));
vi.mock("@/api/dietaryNeeds", () => ({ getDietaryNeeds: mocks.getDietaryNeeds, saveDietaryNeeds: mocks.saveDietaryNeeds }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const renderPage = () => renderWithProviders(<DietSettings />, { route: "/settings/diet", path: "/settings/diet", otherRoutes: { "/settings": "Settings page" } });
const save = () => userEvent.click(screen.getByRole("button", { name: "Save" }));

describe("diet and allergies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getDietaryNeeds.mockResolvedValue({ diet: null, avoids: [] });
    mocks.saveDietaryNeeds.mockImplementation((needs: unknown) => Promise.resolve(needs));
  });

  it("starts with no special diet and says who sees it", async () => {
    renderPage();
    expect((await screen.findByRole("option", { name: "No special diet" })).getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual(["No special diet", "VegetarianNo meat or fish", "VeganNothing from animals", "PescetarianFish, but no meat"]);
    expect(screen.getByRole("button", { name: "Must not contain Nothing" })).toBeTruthy();
    expect(screen.getByText(/Everyone in your household can see this/)).toBeTruthy();
  });

  it("saves the diet and what is chosen in the sheet, and goes back", async () => {
    mocks.getDietaryNeeds.mockResolvedValue({ diet: null, avoids: ["sesame"] });
    renderPage();
    await userEvent.click(await screen.findByRole("option", { name: /^Vegetarian/ }));
    await userEvent.click(screen.getByRole("button", { name: "Must not contain Sesame" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Must not contain" }));
    await userEvent.click(sheet.getByRole("button", { name: "Nuts" }));
    await userEvent.click(sheet.getByRole("button", { name: "Milk" }));
    await userEvent.click(sheet.getByRole("button", { name: "Sesame" }));
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Must not contain Milk, nuts" })).toBeTruthy();
    await save();
    expect(mocks.saveDietaryNeeds).toHaveBeenCalledWith({ diet: "vegetarian", avoids: ["nuts", "milk"] });
    expect(await screen.findByText("Settings page")).toBeTruthy();
  });

  it("keeps the chosen diet when its row is tapped again, and can go back to none", async () => {
    mocks.getDietaryNeeds.mockResolvedValue({ diet: "vegan", avoids: [] });
    renderPage();
    await userEvent.click(await screen.findByRole("option", { name: /^Vegan/ }));
    expect(screen.getByRole("option", { name: /^Vegan/ }).getAttribute("aria-selected")).toBe("true");
    await userEvent.click(screen.getByRole("option", { name: "No special diet" }));
    await save();
    expect(mocks.saveDietaryNeeds).toHaveBeenCalledWith({ diet: null, avoids: [] });
  });

  it("stays with what was chosen when saving fails", async () => {
    mocks.saveDietaryNeeds.mockRejectedValue(new Error("offline"));
    renderPage();
    await userEvent.click(await screen.findByRole("option", { name: /^Vegan/ }));
    await save();
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(screen.getByRole("option", { name: /^Vegan/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("cannot save before it is loaded, and loads again after a failure", async () => {
    mocks.getDietaryNeeds.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("option", { name: /^Vegan/ })).toBeTruthy();
    expect(mocks.saveDietaryNeeds).not.toHaveBeenCalled();
  });
});
