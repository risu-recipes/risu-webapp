import type { CookedEvent } from "@risu/shared/recipe";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { CookedHistorySheet } from "./cookedHistorySheet";

const entry = (id: string, day: number): CookedEvent => ({ id, cookedAt: new Date(2025, 11, day, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true }) as CookedEvent;

const Harness = ({ initial }: { initial: CookedEvent[] }) => {
  const [events, setEvents] = useState(initial);
  return (
    <MemoryRouter>
      <CookedHistorySheet
        events={events}
        isOpen
        onOpenChange={() => {}}
        onRemove={async (event) => {
          setEvents((current) => current.filter((other) => other.id !== event.id));
          return true;
        }}
      />
    </MemoryRouter>
  );
};

describe("the cooked history sheet", () => {
  it("moves focus to the next delete button when an entry is deleted", async () => {
    render(<Harness initial={[entry("e1", 2), entry("e2", 1)]} />);
    const [first, second] = await screen.findAllByRole("button", { name: /^Remove the entry of/ });
    await userEvent.click(first!);
    await waitFor(() => expect(document.activeElement).toBe(second));
  });

  it("keeps focus in the sheet once the last entry is deleted, so Escape still reaches it", async () => {
    render(<Harness initial={[entry("e1", 2)]} />);
    await userEvent.click(await screen.findByRole("button", { name: /^Remove the entry of/ }));
    await screen.findByText("Not cooked yet");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("dialog")));
  });
});
