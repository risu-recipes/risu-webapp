import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan, plannedCopy } from "@/test/mealPlanFixtures";
import { EntrySheet } from "./entrySheet";

const mocks = vi.hoisted(() => ({ copyPlannedRecipe: vi.fn() }));

vi.mock("@/api/mealPlan", () => mocks);

const slot = makePlan().slots[2];
const handlers = { onReroll: vi.fn(), onSwap: vi.fn(), onMove: vi.fn(), onClear: vi.fn(), onSaveDetails: vi.fn(), onClose: vi.fn() };

const renderSheet = (entry = makeEntry(), isShared = false) =>
  render(
    <MemoryRouter>
      <EntrySheet entry={entry} slot={slot} isShared={isShared} isPending={false} {...handlers} />
    </MemoryRouter>
  );

describe("entry sheet", () => {
  beforeEach(() => vi.clearAllMocks());

  it("names the day and slot and shows the recipe's facts", async () => {
    renderSheet();
    expect(await screen.findByText("Wed 16 Dec · Dinner")).toBeTruthy();
    expect(screen.getByText("30 min · Easy")).toBeTruthy();
  });

  it("says whom the meal does not suit and why", async () => {
    renderSheet(makeEntry({ unsuitableFor: [{ userId: "u1", displayName: "Anna", contents: ["meat", "fish"] }, { userId: "u2", displayName: "Leo", contents: ["peanuts"] }] }));
    const notice = within(await screen.findByRole("alert"));
    expect(notice.getByText("Does not suit everyone")).toBeTruthy();
    expect(notice.getByText("Anna: meat, fish")).toBeTruthy();
    expect(notice.getByText("Leo: peanuts")).toBeTruthy();
  });

  it("offers swap, move and clear, and no re-roll for a meal somebody picked", async () => {
    renderSheet();
    await userEvent.click(await screen.findByRole("option", { name: /Swap recipe/ }));
    await userEvent.click(screen.getByRole("option", { name: /Move to another day/ }));
    await userEvent.click(screen.getByRole("option", { name: /Clear slot/ }));
    expect(handlers.onSwap).toHaveBeenCalled();
    expect(handlers.onMove).toHaveBeenCalled();
    expect(handlers.onClear).toHaveBeenCalled();
    expect(screen.queryByRole("option", { name: /Re-roll/ })).toBeNull();
  });

  it("offers a re-roll for a meal a rule picked", async () => {
    renderSheet(makeEntry({ source: { type: "rule", ruleId: "x", ruleName: "Weeknight" } }));
    await userEvent.click(await screen.findByRole("option", { name: /Re-roll/ }));
    expect(handlers.onReroll).toHaveBeenCalled();
  });

  it("has nothing to open for a text or a recipe that is gone", async () => {
    renderSheet(makeEntry({ recipeId: null, recipe: null, title: "Leftovers" }));
    await screen.findByText("Leftovers");
    expect(screen.queryByRole("option", { name: /Open recipe/ })).toBeNull();
  });

  it("in a shared plan, names who added the entry with a link to their profile", async () => {
    renderSheet(makeEntry(), true);
    expect((await screen.findByRole("link", { name: "Jan" })).getAttribute("href")).toBe("/u/jan");
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent === "added by Jan")).toBeTruthy();
  });

  it("names a deleted account without a link", async () => {
    renderSheet(makeEntry({ addedBy: { userId: "deleted-user", displayName: "Deleted user", username: null } }), true);
    expect(await screen.findByText("Deleted user")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Deleted user" })).toBeNull();
  });

  it("starts at the recipe's servings and saves more servings and a note", async () => {
    renderSheet();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect((await screen.findByRole("textbox", { name: "Servings" }) as HTMLInputElement).value).toBe("4");
    await userEvent.click(screen.getAllByRole("button", { name: /Increase/ })[0]);
    await userEvent.type(screen.getByRole("textbox", { name: "Note" }), " Double the sauce ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(handlers.onSaveDetails).toHaveBeenCalledWith({ servings: 5, note: "Double the sauce" });
  });

  it("keeps following the recipe's servings when they are set back to them", async () => {
    renderSheet(makeEntry({ servings: 6, note: "Guests" }));
    expect((await screen.findByRole("textbox", { name: "Servings" }) as HTMLInputElement).value).toBe("6");
    expect((screen.getByRole("textbox", { name: "Note" }) as HTMLTextAreaElement).value).toBe("Guests");
    await userEvent.click(screen.getAllByRole("button", { name: /Decrease/ })[0]);
    await userEvent.click(screen.getAllByRole("button", { name: /Decrease/ })[0]);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(handlers.onSaveDetails).toHaveBeenCalledWith({ servings: null, note: "Guests" });
  });

  it("keeps the servings of an entry whose field was emptied", async () => {
    renderSheet(makeEntry({ servings: 6 }));
    const field = await screen.findByRole("textbox", { name: "Servings" }) as HTMLInputElement;
    await userEvent.clear(field);
    await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "Guests");
    expect(field.value).toBe("6");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(handlers.onSaveDetails).toHaveBeenCalledWith({ servings: 6, note: "Guests" });
  });

  it("asks how often to make a recipe that gives no servings", async () => {
    renderSheet(makeEntry({ recipe: { ...makeEntry().recipe!, servings: 0 } }));
    const field = await screen.findByRole<HTMLInputElement>("textbox", { name: "Amount" });
    expect(field.value).toBe("1");
    expect(screen.getByText("This recipe gives no servings")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Servings" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^Increase/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(handlers.onSaveDetails).toHaveBeenCalledWith({ servings: 1.5, note: "" });
  });

  describe("for a recipe from elsewhere", () => {
    const planned = (myCopyId: string | null = null) => makeEntry({ recipeId: null, copy: { ...plannedCopy, myCopyId } });

    it("names the source and saves a copy, which can be opened from then on", async () => {
      mocks.copyPlannedRecipe.mockResolvedValue({ id: "mine" });
      renderSheet(planned());
      expect((await screen.findByText("TheMealDB")).closest("p")!.textContent).toBe("TheMealDB· not saved");
      await userEvent.click(screen.getByRole("option", { name: /Save a copy/ }));
      expect(mocks.copyPlannedRecipe).toHaveBeenCalledExactlyOnceWith("copy1");
      expect(await screen.findByRole("option", { name: "Open your copy" })).toBeTruthy();
      expect(screen.queryByText(/not saved/)).toBeNull();
    });

    it("offers no second copy", async () => {
      renderSheet(planned("mine"));
      expect(await screen.findByRole("option", { name: "Open your copy" })).toBeTruthy();
      expect(screen.queryByRole("option", { name: /Save a copy/ })).toBeNull();
    });
  });

  it("has no servings for an own text", async () => {
    renderSheet(makeEntry({ recipeId: null, recipe: null, title: "Leftovers" }));
    await screen.findByRole("textbox", { name: "Note" });
    expect(screen.queryByRole("textbox", { name: "Servings" })).toBeNull();
  });
});
