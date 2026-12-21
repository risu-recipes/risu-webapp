import type { PublicUser } from "@risu/shared/user";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRecipe } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { newTimer } from "../../../utils/cookTimers/cookTimer";
import { getCookTimers, setCookTimers } from "../../../utils/cookTimers/timerStorage";
import { getRecipeStepProgress } from "../../../utils/recipeUtils/storeStepProgression";
import { Cook } from "../cook";

const mocks = vi.hoisted(() => ({
  user: { id: "u1", units: "original" } as Partial<PublicUser> | null,
  cookedNow: vi.fn(),
}));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, userLoggedIn: mocks.user !== null }) }));
vi.mock("../../../hooks/useRecipe", () => ({
  useRecipe: () => ({
    recipe: makeRecipe({
      id: "r1",
      title: "Curry",
      stepCategories: [
        {
          name: "Curry",
          steps: [
            { id: "s1", text: "Simmer for 10–15 minutes.", ingredientRefs: [] },
            { id: "s2", text: "Bake for 15 minutes.", ingredientRefs: [], timer: { seconds: 1500 } },
            { id: "s3", text: "Rest for 1 hour.", ingredientRefs: [], timer: "off" },
          ],
        },
      ],
    }),
    isLoading: false,
    error: null,
    retry: vi.fn(),
  }),
}));
vi.mock("../../../hooks/useCooked", () => ({ useCooked: () => ({ events: [], cookedNow: mocks.cookedNow }) }));
vi.mock("../../../hooks/useWakeLock", () => ({ useWakeLock: () => ({ isSupported: true, isActive: true }) }));
vi.mock("../../../utils/cookTimers/alarm", () => ({ playAlarm: vi.fn(), unlockAlarm: vi.fn() }));

const renderCook = () => renderWithProviders(<Cook />, { route: "/recipe/r1/cook", path: "/recipe/:id/cook", otherRoutes: { "/recipe/:id": "Recipe page" } });
const next = () => userEvent.click(screen.getByRole("button", { name: /^(Next step|Finish)$/ }));
const finish = async () => {
  await next();
  await next();
  await next();
  await screen.findByRole("button", { name: "Cooked it" });
};
const startOffer = () => userEvent.click(screen.getByRole("button", { name: /Start a 10 min timer/ }));

describe("timers in cook mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.user = { id: "u1", units: "original" };
    mocks.cookedNow.mockResolvedValue(undefined);
  });

  it("offers the time of the text, underlined, starting a range at its shorter end", async () => {
    renderCook();
    expect(screen.getByText("10–15 minutes").classList.contains("timer-mention")).toBe(true);
    const offer = screen.getByRole("button", { name: /Start a 10 min timer/ });
    expect(offer.textContent).toMatch("10–15 min");
    await startOffer();
    expect(screen.getByRole("timer").textContent).toMatch(/10:00|09:5\d/);
    expect(screen.getByText(/10 min · ready at/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Start a 10 min timer/ })).toBeNull();
    expect(getCookTimers("r1")).toMatchObject([{ stepId: "s1", seconds: 600, maxSeconds: 900, offer: 0 }]);
  });

  it("offers a step's own time without underlining the text, and none when its timer is off", async () => {
    renderCook();
    await next();
    expect(screen.getByRole("button", { name: /Start a 25 min timer/ }).textContent).toMatch("25:00");
    expect(screen.getByRole("heading", { name: "Bake for 15 minutes." }).querySelector(".timer-mention")).toBeNull();
    await next();
    expect(screen.getByRole("heading", { name: "Rest for 1 hour." })).toBeTruthy();
    // The step before stays until its exit animation is over
    await waitFor(() => expect(screen.queryByRole("button", { name: /timer/ })).toBeNull());
  });

  it("pauses, resumes, adds a minute and stops", async () => {
    renderCook();
    await startOffer();
    await userEvent.click(screen.getByRole("button", { name: "Add 1 min" }));
    expect(screen.getByText(/11 min · ready at/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Pause timer" }));
    expect(screen.getByText("11 min · paused")).toBeTruthy();
    expect(getCookTimers("r1")[0].pausedLeft).toBeGreaterThan(600_000);
    await userEvent.click(screen.getByRole("button", { name: "Resume timer" }));
    await userEvent.click(screen.getByRole("button", { name: "Stop timer" }));
    expect(screen.getByRole("button", { name: /Start a 10 min timer/ })).toBeTruthy();
    expect(getCookTimers("r1")).toEqual([]);
  });

  it("starts a timer of any length for the step from the menu", async () => {
    renderCook();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByRole("heading", { name: "Timer for step 2" })).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("radio", { name: "20 min" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Start 20 min timer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("timer").textContent).toMatch(/20:00|19:5\d/);
    // The step's own offer stays beside it
    expect(screen.getByRole("button", { name: /Start a 25 min timer/ })).toBeTruthy();
  });

  it("shows the timers of other steps above the buttons, instead of the swipe hint, and goes to their step", async () => {
    renderCook();
    expect(screen.getByText("Swipe or use the arrow keys to change steps")).toBeTruthy();
    await startOffer();
    expect(screen.getAllByTestId("timer-dot")).toHaveLength(1);
    await next();
    const row = screen.getByRole("button", { name: /Step 1 · Curry/ });
    expect(row.textContent).toMatch(/10:00|09:5\d/);
    expect(screen.queryByText("Swipe or use the arrow keys to change steps")).toBeNull();
    await userEvent.click(row);
    expect(await screen.findByText("Step 1 of 3")).toBeTruthy();
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("asks before leaving while a timer runs, and stops the timers when leaving", async () => {
    renderCook();
    await startOffer();
    await userEvent.click(screen.getByRole("button", { name: "Leave cooking mode" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Stop cooking?")).toBeTruthy();
    expect(within(dialog).getByText("1 timer is still running. Leaving cooking mode stops it.")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep cooking" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("timer")).toBeTruthy();

    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Stop timers and leave" }));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
    expect(getCookTimers("r1")).toEqual([]);
  });

  it("leaves without asking when no timer runs", async () => {
    renderCook();
    await userEvent.click(screen.getByRole("button", { name: "Leave cooking mode" }));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
  });

  it("asks before logging Cooked it while a timer runs", async () => {
    renderCook();
    await next();
    await userEvent.click(screen.getByRole("button", { name: /Start a 25 min timer/ }));
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(mocks.cookedNow).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Stop timers and leave" }));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
    expect(mocks.cookedNow).toHaveBeenCalledTimes(1);
    expect(getCookTimers("r1")).toEqual([]);
  });

  it("keeps the timers and stays when logging Cooked it fails", async () => {
    mocks.cookedNow.mockRejectedValue(new Error("offline"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    renderCook();
    await startOffer();
    await finish();
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Stop timers and leave" }));
    await waitFor(() => expect(mocks.cookedNow).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.queryByText("Recipe page")).toBeNull();
    expect(getCookTimers("r1")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Step 1 · Curry/ })).toBeTruthy();
    consoleError.mockRestore();
  });

  it("opens on the finished screen again, timers kept, when reloaded there while a timer runs", async () => {
    const { unmount } = renderCook();
    await startOffer();
    await finish();
    unmount();
    renderCook();
    expect(screen.getByRole("button", { name: "Cooked it" })).toBeTruthy();
    expect(getCookTimers("r1")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Step 1 · Curry/ })).toBeTruthy();
  });

  it("starts over once the timers of the finished session are all up", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { unmount } = renderCook();
      await startOffer();
      await finish();
      unmount();
      vi.setSystemTime(Date.now() + 700_000);
      renderCook();
      expect(screen.getByText("Step 1 of 3")).toBeTruthy();
      expect(getCookTimers("r1")).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks the last step as not done when going from the finished screen to a timer's step", async () => {
    const { unmount } = renderCook();
    await startOffer();
    await finish();
    await userEvent.click(screen.getByRole("button", { name: /Step 1 · Curry/ }));
    expect(await screen.findByText("Step 1 of 3")).toBeTruthy();
    expect(getRecipeStepProgress("r1").done).not.toContain(2);
    // Opened again, it goes on there with its timer instead of starting over
    unmount();
    renderCook();
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("leaves out a timer of a step the recipe no longer has", async () => {
    setCookTimers("r1", [newTimer("t1", "gone", Date.now(), 600)]);
    renderCook();
    await next();
    expect(screen.queryByRole("button", { name: /Step \d · / })).toBeNull();
    expect(screen.getByText("Swipe or use the arrow keys to change steps")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Leave cooking mode" }));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
  });

  it("rings in the step when a timer is up and offers the rest of the range", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderCook();
      await startOffer();
      await act(async () => {
        vi.advanceTimersByTime(600_000);
      });
      expect(await screen.findByText("Time's up: 10 min")).toBeTruthy();
      expect(screen.getByText("The recipe says 10–15 min")).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Add 2½ min" }));
      expect(screen.getByRole("timer").textContent).toMatch(/02:30|02:2\d/);
    } finally {
      vi.useRealTimers();
    }
  });
});
