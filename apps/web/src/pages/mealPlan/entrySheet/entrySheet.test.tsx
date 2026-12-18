import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan } from "../../../test/mealPlanFixtures";
import { EntrySheet } from "./entrySheet";

const slot = makePlan().slots[2];
const handlers = { onReroll: vi.fn(), onSwap: vi.fn(), onMove: vi.fn(), onClear: vi.fn(), onClose: vi.fn() };

const renderSheet = (entry = makeEntry(), isShared = false) =>
  render(
    <MemoryRouter>
      <EntrySheet entry={entry} slot={slot} isShared={isShared} {...handlers} />
    </MemoryRouter>
  );

describe("entry sheet", () => {
  beforeEach(() => vi.clearAllMocks());

  it("names the day and slot and shows the recipe's facts", async () => {
    renderSheet();
    expect(await screen.findByText("Wed 16 Dec · Dinner")).toBeTruthy();
    expect(screen.getByText("30 min · Easy")).toBeTruthy();
  });

  it("offers swap, move and clear, and no re-roll for a meal somebody picked", async () => {
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: /Swap recipe/ }));
    await userEvent.click(screen.getByRole("button", { name: /Move to another day/ }));
    await userEvent.click(screen.getByRole("button", { name: /Clear slot/ }));
    expect(handlers.onSwap).toHaveBeenCalled();
    expect(handlers.onMove).toHaveBeenCalled();
    expect(handlers.onClear).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Re-roll/ })).toBeNull();
  });

  it("offers a re-roll for a meal a rule picked", async () => {
    renderSheet(makeEntry({ source: { type: "rule", ruleId: "x", ruleName: "Weeknight" } }));
    await userEvent.click(await screen.findByRole("button", { name: /Re-roll/ }));
    expect(handlers.onReroll).toHaveBeenCalled();
  });

  it("has nothing to open for a text or a recipe that is gone", async () => {
    renderSheet(makeEntry({ recipeId: null, recipe: null, title: "Leftovers" }));
    await screen.findByText("Leftovers");
    expect(screen.queryByRole("button", { name: /Open recipe/ })).toBeNull();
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
});
