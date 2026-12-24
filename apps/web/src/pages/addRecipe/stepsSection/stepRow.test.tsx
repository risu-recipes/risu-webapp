import type { Step } from "../../../models/recipe";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { StepIngredientsContext } from "./stepIngredientLinks";
import { StepRow } from "./stepRow";

const step = (patch: Partial<Step> = {}): Step => ({ id: "s1", text: "Fry for one minute.", ingredientRefs: [], ...patch });
const ingredients = [{ id: "i1", name: "Rice" }, { id: "i2", name: "Milk" }, { id: "i3", name: "" }];
const pictures = { srcFor: vi.fn<(id: string) => string | null>(() => null), pick: vi.fn(), remove: vi.fn() };

/** The row with the step kept in state, as the editor does; `changes` sees every new step */
function Editor({ initial, changes, names = ingredients }: { initial: Step; changes: (step: Step) => void; names?: typeof ingredients }) {
  const [current, setCurrent] = useState(initial);
  const change = (_index: number, next: Step) => {
    changes(next);
    setCurrent(next);
  };
  return (
    <StepIngredientsContext value={names}>
      <StepRow step={current} handle={null} index={0} count={1} number={2} language="en" pictures={pictures} handlers={{ change, move: vi.fn(), remove: vi.fn(), enter: vi.fn() }} />
    </StepIngredientsContext>
  );
}

const renderRow = (initial: Step, names?: typeof ingredients) => {
  const changes = vi.fn();
  const view = render(<Editor initial={initial} changes={changes} names={names} />);
  return { ...view, changes };
};

const chips = () => screen.queryAllByRole("button").filter((button) => button.classList.contains("step-chip")).map((button) => button.textContent);

const openSheet = async (name: RegExp | string) => {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("dialog");
};
const chooseFromMenu = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name: "Options for Step 2" }));
  await userEvent.click(await screen.findByRole("option", { name }));
};

describe("step row", () => {
  it("shows only what is set: nothing for a step without a time, a picture or links", () => {
    renderRow(step({ text: "Serve" }));
    expect(chips()).toEqual([]);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows each time the text names, and follows the text as it changes", async () => {
    renderRow(step({ text: "Fry 1 min, then simmer 10–15 minutes" }));
    expect(chips()).toEqual(["1 min", "10–15 min"]);
    await userEvent.clear(screen.getByRole("textbox", { name: "Step 2" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Step 2" }), "Simmer 20 minutes");
    expect(chips()).toEqual(["20 min"]);
  });

  it("shows an own time, and no chip when the timer is off", () => {
    const { unmount } = renderRow(step({ timer: { seconds: 1500 } }));
    expect(screen.getByRole("button", { name: "Own timer 25 min, change" }).textContent).toBe("25 min");
    expect(chips()).toHaveLength(1);
    unmount();
    renderRow(step({ timer: "off" }));
    expect(chips()).toEqual([]);
  });

  it("sets an own range in the sheet of the chip", async () => {
    const { changes } = renderRow(step({ text: "Simmer 10–15 minutes" }));
    const sheet = await openSheet(/from the text/);
    expect(within(sheet).getByRole("heading", { name: "Timer for step 2" })).toBeTruthy();
    expect((within(sheet).getByRole("radio", { name: "From the text: 10–15 min" }) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(within(sheet).getByRole("radio", { name: "My own time" }));
    // The fields start with the time of the text
    const from = within(sheet).getByRole("textbox", { name: "From, minutes" });
    const to = within(sheet).getByRole("textbox", { name: "To, minutes" });
    expect((from as HTMLInputElement).value).toBe("10");
    expect((to as HTMLInputElement).value).toBe("15");
    await userEvent.clear(to);
    await userEvent.type(to, "20");
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes).toHaveBeenLastCalledWith(expect.objectContaining({ timer: { seconds: 600, maxSeconds: 1200 } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Own timer 10–20 min, change" })).toBeTruthy();
  });

  it("turns the timer off, and back to the text from the menu", async () => {
    const { changes } = renderRow(step());
    let sheet = await openSheet(/from the text/);
    await userEvent.click(within(sheet).getByRole("radio", { name: "No timer" }));
    expect(within(sheet).getByText("Cooking mode offers no timer for this step")).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes).toHaveBeenLastCalledWith(expect.objectContaining({ timer: "off" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chips()).toEqual([]);

    await chooseFromMenu("Change timer");
    sheet = await screen.findByRole("dialog");
    await userEvent.click(within(sheet).getByRole("radio", { name: "From the text: 1 min" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes.mock.lastCall?.[0]).not.toHaveProperty("timer");
  });

  it("adds a time from the menu when the text names none, and checks the fields", async () => {
    const { changes } = renderRow(step({ text: "Bake until golden" }));
    await chooseFromMenu("Add timer");
    let sheet = await screen.findByRole("dialog");
    expect(within(sheet).queryByRole("radio", { name: /From the text/ })).toBeNull();
    expect((within(sheet).getByRole("radio", { name: "My own time" }) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(within(sheet).getByRole("alert").textContent).toBe("Enter the minutes");

    const from = within(sheet).getByRole("textbox", { name: "From, minutes" });
    const to = within(sheet).getByRole("textbox", { name: "To, minutes" });
    await userEvent.type(from, "15");
    await userEvent.type(to, "10");
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(within(sheet).getByRole("alert").textContent).toBe("\"To\" has to be longer than the first time");

    await userEvent.clear(to);
    await userEvent.clear(from);
    await userEvent.type(from, "1500");
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(within(sheet).getByRole("alert").textContent).toBe("A timer runs for 24 hours at most");
    expect(changes).not.toHaveBeenCalled();

    await userEvent.clear(from);
    await userEvent.type(from, "25");
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes).toHaveBeenLastCalledWith(expect.objectContaining({ timer: { seconds: 1500 } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Taking the own time away leaves nothing behind, so a time typed later becomes a timer again
    sheet = await openSheet("Own timer 25 min, change");
    await userEvent.click(within(sheet).getByRole("radio", { name: "No timer" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes.mock.lastCall?.[0]).not.toHaveProperty("timer");
  });

  it("links and unlinks ingredients in a sheet, opened from the menu or a chip", async () => {
    const { changes } = renderRow(step({ text: "Mix", ingredientRefs: ["i2"] }));
    expect(chips()).toEqual(["Milk"]);
    await chooseFromMenu("Link ingredients");
    let sheet = await screen.findByRole("dialog", { name: "Ingredients for step 2" });
    // An ingredient without a name cannot be told apart, so it is not offered
    expect(within(sheet).getAllByRole("option").map((option) => option.textContent)).toEqual(["Rice", "Milk"]);
    await userEvent.click(within(sheet).getByRole("option", { name: "Rice" }));
    expect(changes).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes).toHaveBeenLastCalledWith(expect.objectContaining({ ingredientRefs: ["i2", "i1"] }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chips()).toEqual(["Milk", "Rice"]);

    sheet = await openSheet("Linked ingredient Milk, change");
    await userEvent.click(within(sheet).getByRole("option", { name: "Milk" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes).toHaveBeenLastCalledWith(expect.objectContaining({ ingredientRefs: ["i1"] }));
  });

  it("leaves out a link to a deleted ingredient, and says when there is nothing to link", async () => {
    renderRow(step({ text: "Mix", ingredientRefs: ["gone"] }), []);
    expect(chips()).toEqual([]);
    await chooseFromMenu("Link ingredients");
    expect(within(await screen.findByRole("dialog")).getByText("Add ingredients to the recipe first.")).toBeTruthy();
  });

  it("replaces and removes the picture from the menu", async () => {
    pictures.srcFor.mockReturnValue("blob:x");
    renderRow(step());
    expect(screen.getByRole("img", { name: "Picture of step 2" })).toBeTruthy();
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const opened = vi.spyOn(input, "click");
    await chooseFromMenu("Replace picture");
    expect(opened).toHaveBeenCalledTimes(1);
    const file = new File(["x"], "a.png", { type: "image/png" });
    await userEvent.upload(input, file);
    expect(pictures.pick).toHaveBeenCalledWith("s1", file);
    await chooseFromMenu("Remove picture");
    expect(pictures.remove).toHaveBeenCalledWith("s1");
    pictures.srcFor.mockReturnValue(null);
  });
});
