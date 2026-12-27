import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan } from "@/test/mealPlanFixtures";
import { indexEntries } from "../utils/planEntries";
import { MoveSheet } from "./moveSheet";

const slots = makePlan().slots;
const entry = makeEntry();
const other = makeEntry({ id: "e2", date: "2026-12-17", slotId: "dinner", title: "Pasta" });
const onMove = vi.fn();

const renderSheet = () => render(<MoveSheet entry={entry} today="2026-12-16" slots={slots} entries={indexEntries([entry, other])} range={{ from: "2026-12-14", to: "2026-12-20" }} isPending={false} onMove={onMove} onClose={vi.fn()} />);

describe("move sheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onMove.mockResolvedValue(true);
  });

  it("cannot move to where the entry already is", async () => {
    renderSheet();
    expect((await screen.findByRole("button", { name: "Move" })).hasAttribute("disabled")).toBe(true);
  });

  it("moves to another day and slot", async () => {
    renderSheet();
    const day = await screen.findByLabelText("Day");
    await userEvent.clear(day);
    await userEvent.type(day, "2026-12-18");
    await userEvent.click(screen.getByRole("radio", { name: "Lunch" }));
    await userEvent.click(screen.getByRole("button", { name: "Move" }));
    expect(onMove).toHaveBeenCalledWith({ date: "2026-12-18", slotId: "lunch" });
  });

  it("says it swaps when the target holds a meal", async () => {
    renderSheet();
    const day = await screen.findByLabelText("Day");
    await userEvent.clear(day);
    await userEvent.type(day, "2026-12-17");
    expect(screen.getByText("This swaps places with Pasta.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Swap" }));
    expect(onMove).toHaveBeenCalledWith({ date: "2026-12-17", slotId: "dinner" });
  });

  it("cannot tell whether a day outside the view holds a meal, and says what would happen", async () => {
    renderSheet();
    const day = await screen.findByLabelText("Day");
    await userEvent.clear(day);
    await userEvent.type(day, "2027-01-05");
    expect(screen.getByText("If that slot holds a meal, the two swap places.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Move" }));
    expect(onMove).toHaveBeenCalledWith({ date: "2027-01-05", slotId: "dinner" });
  });

  it("does not move a meal into the past, where it could not be changed again", async () => {
    renderSheet();
    const day = await screen.findByLabelText("Day");
    expect(day.getAttribute("min")).toBe("2026-12-16");
    await userEvent.clear(day);
    await userEvent.type(day, "2026-12-15");
    expect(screen.getByText("Pick today or a later day.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move" }).hasAttribute("disabled")).toBe(true);
  });
});
