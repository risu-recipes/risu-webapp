import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TimeZoneDialog } from "./timeZoneDialog";

const onSave = vi.fn();
const onOpenChange = vi.fn();

const field = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Time zone" });
const optionNames = () => screen.queryAllByRole("option").map((option) => option.textContent);

describe("time zone dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-24T12:00:00Z"));
    vi.spyOn(Intl, "supportedValuesOf").mockReturnValue(["America/New_York", "Asia/Tokyo", "Europe/Berlin", "Europe/London", "Europe/Vienna"]);
    onSave.mockResolvedValue(true);
    render(<TimeZoneDialog timeZone="Europe/Berlin" isOpen onOpenChange={onOpenChange} title="Time zone" label="Time zone" hint="Decides what today is" isPending={false} onSave={onSave} />);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts with the zone set so far and opens the whole list, by difference to GMT", async () => {
    expect(field().value).toBe("Berlin (GMT+1)");
    await userEvent.click(field());
    await screen.findAllByRole("option");
    expect(optionNames()).toEqual(["New York (GMT-5)", "London (GMT)", "UTC", "Berlin (GMT+1)", "Vienna (GMT+1)", "Tokyo (GMT+9)"]);
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("Berlin (GMT+1)");
  });

  it("narrows the list to what is typed over the old zone, and saves the picked one", async () => {
    await userEvent.click(field());
    await userEvent.keyboard("GMT+1");
    expect(field().value).toBe("GMT+1");
    await waitFor(() => expect(optionNames()).toEqual(["Berlin (GMT+1)", "Vienna (GMT+1)"]));
    await userEvent.click(screen.getByRole("option", { name: "Vienna (GMT+1)" }));
    expect(field().value).toBe("Vienna (GMT+1)");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("Europe/Vienna");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("takes the first match with Enter", async () => {
    await userEvent.click(field());
    await userEvent.keyboard("tok{Enter}");
    await waitFor(() => expect(field().value).toBe("Tokyo (GMT+9)"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("Asia/Tokyo");
  });

  it("keeps the zone when Enter is pressed without typing, or on the zone set so far", async () => {
    await userEvent.click(field());
    await screen.findAllByRole("option");
    await userEvent.keyboard("{Enter}");
    expect(field().value).toBe("Berlin (GMT+1)");
    await userEvent.clear(field());
    await userEvent.type(field(), "GMT+1");
    await waitFor(() => expect(optionNames()).toEqual(["Berlin (GMT+1)", "Vienna (GMT+1)"]));
    await userEvent.keyboard("{ArrowDown}");
    while (!screen.getByRole("option", { name: "Berlin (GMT+1)" }).hasAttribute("data-focused")) await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(field().value).toBe("Berlin (GMT+1)"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("says when nothing matches and goes back to the old zone on leaving the field", async () => {
    await userEvent.click(field());
    await userEvent.keyboard("atlantis");
    expect(await screen.findByText("No time zone found")).toBeTruthy();
    await userEvent.tab();
    expect(field().value).toBe("Berlin (GMT+1)");
    // Cleared by hand it is no zone either
    await userEvent.clear(field());
    await userEvent.tab();
    expect(field().value).toBe("Berlin (GMT+1)");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
