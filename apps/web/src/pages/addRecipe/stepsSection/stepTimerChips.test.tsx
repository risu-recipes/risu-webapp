import type { Step } from "../../../models/recipe";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { StepTimerChips } from "./stepTimerChips";

const step = (patch: Partial<Step> = {}): Step => ({ id: "s1", text: "Fry for one minute.", ingredientRefs: [], ...patch });

/** The chips with the step kept in state, as the editor does; `changes` sees every new step */
function Editor({ initial, changes }: { initial: Step; changes: (step: Step) => void }) {
  const [current, setCurrent] = useState(initial);
  return (
    <StepTimerChips
      step={current}
      language="en"
      stepNumber={2}
      onChange={(next) => {
        changes(next);
        setCurrent(next);
      }}
    />
  );
}

const renderChips = (initial: Step) => {
  const changes = vi.fn();
  const view = render(<Editor initial={initial} changes={changes} />);
  return { ...view, changes };
};

const openSheet = async (name: RegExp | string) => {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("dialog");
};

describe("step timer chips", () => {
  it("show each time the text names, and follow the text as it changes", () => {
    const { rerender } = render(<StepTimerChips step={step({ text: "Fry 1 min, then simmer 10–15 minutes" })} language="en" stepNumber={2} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Timer 1 min from the text, change" }).textContent).toBe("1 min · from text");
    expect(screen.getByRole("button", { name: "Timer 10–15 min from the text, change" })).toBeTruthy();
    rerender(<StepTimerChips step={step({ text: "Simmer 20 minutes" })} language="en" stepNumber={2} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Timer 20 min from the text, change" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /1 min from the text/ })).toBeNull();
    rerender(<StepTimerChips step={step({ text: "Serve" })} language="en" stepNumber={2} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Add timer" })).toBeTruthy();
  });

  it("show an own time, whose x goes back to the text", async () => {
    const { changes } = renderChips(step({ timer: { seconds: 1500 } }));
    expect(screen.getByRole("button", { name: "Own timer 25 min, change" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove own time" }));
    expect(changes).toHaveBeenLastCalledWith({ id: "s1", text: "Fry for one minute.", ingredientRefs: [] });
    expect(screen.getByRole("button", { name: "Timer 1 min from the text, change" })).toBeTruthy();
  });

  it("show No timer when the timer is off", () => {
    renderChips(step({ timer: "off" }));
    expect(screen.getByRole("button", { name: "No timer, change" }).textContent).toBe("No timer");
  });

  it("set an own range in the sheet", async () => {
    const { changes } = renderChips(step({ text: "Simmer 10–15 minutes" }));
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

  it("turn the timer off, and back to the text, in the sheet", async () => {
    const { changes } = renderChips(step());
    let sheet = await openSheet(/from the text/);
    await userEvent.click(within(sheet).getByRole("radio", { name: "No timer" }));
    expect(within(sheet).getByText("Cooking mode offers no timer for this step")).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes).toHaveBeenLastCalledWith(expect.objectContaining({ timer: "off" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    sheet = await openSheet("No timer, change");
    await userEvent.click(within(sheet).getByRole("radio", { name: "From the text: 1 min" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(changes.mock.lastCall?.[0]).not.toHaveProperty("timer");
  });

  it("open with My own time when the text names no time, and check the fields", async () => {
    const { changes } = renderChips(step({ text: "Bake until golden" }));
    const sheet = await openSheet("Add timer");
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
  });
});
