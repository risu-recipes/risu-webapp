import { maxSlots } from "@risu/shared/mealPlan";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { makePlan } from "../../../test/mealPlanFixtures";
import { dragWithKeyboard, stubSortableLayout } from "../../../test/sortableLayout";
import { PlanSettings } from "./planSettings";

const mocks = vi.hoisted(() => ({
  api: { saveSlots: vi.fn(), saveFillDays: vi.fn(), saveShowPastDays: vi.fn(), saveUseUpIngredients: vi.fn(), getCalendarFeed: vi.fn(), renewCalendarFeed: vi.fn(), disableCalendarFeed: vi.fn() },
  plan: { plan: undefined as unknown, error: undefined as unknown, retry: vi.fn(), reload: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
  copy: vi.fn(),
  updatePreferences: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("../../../api/mealPlan", () => mocks.api);
vi.mock("../../../api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" }, refresh: mocks.refresh }) }));
vi.mock("../usePlanInfo", () => ({ usePlanInfo: () => mocks.plan }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<typeof import("@heroui/react")>()), toast: mocks.toast }));
vi.mock("../../../utils/clipboard", () => ({ copyText: mocks.copy }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <PlanSettings />
    </MemoryRouter>
  );

describe("meal plan settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.plan = { plan: makePlan(), error: undefined, retry: vi.fn(), reload: vi.fn() };
    mocks.api.saveSlots.mockResolvedValue({});
    mocks.api.saveFillDays.mockResolvedValue({});
    mocks.api.saveShowPastDays.mockResolvedValue({});
    mocks.api.saveUseUpIngredients.mockResolvedValue({});
    mocks.api.getCalendarFeed.mockResolvedValue({ enabled: false, url: null, createdAt: null });
    mocks.api.renewCalendarFeed.mockResolvedValue({ enabled: true, url: "https://recipes.example.org/calendar/abc.ics", createdAt: "2026-12-16T10:00:00.000Z" });
    mocks.api.disableCalendarFeed.mockResolvedValue(undefined);
    mocks.updatePreferences.mockResolvedValue({});
    mocks.refresh.mockResolvedValue(null);
  });

  describe("slots", () => {
    const slotsList = () => screen.getByRole("list", { name: "Meal slots" });
    const removeRow = async (name: string) => {
      await userEvent.click(screen.getByRole("button", { name: `Rename ${name}` }));
      return within(await screen.findByRole("dialog")).findByRole("option", { name: "Remove slot" });
    };

    it("lists the slots by their translated names", () => {
      renderPage();
      expect(within(slotsList()).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Breakfast", "Lunch", "Dinner"]);
    });

    it("saves the whole list with the new slot at the end", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Add slot" }));
      const dialog = await screen.findByRole("dialog");
      await userEvent.type(within(dialog).getByRole("textbox", { name: /Name/ }), "Snack");
      await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(mocks.api.saveSlots).toHaveBeenCalledWith([{ id: "breakfast", name: "Breakfast" }, { id: "lunch", name: "Lunch" }, { id: "dinner", name: "Dinner" }, { name: "Snack" }], 1));
      expect(mocks.plan.reload).toHaveBeenCalled();
    });

    it("renames a slot", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Rename Lunch" }));
      const dialog = await screen.findByRole("dialog");
      const name = within(dialog).getByRole("textbox", { name: /Name/ });
      expect((name as HTMLInputElement).value).toBe("Lunch");
      await userEvent.clear(name);
      await userEvent.type(name, "Brunch");
      await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(mocks.api.saveSlots).toHaveBeenCalledWith([{ id: "breakfast", name: "Breakfast" }, { id: "lunch", name: "Brunch" }, { id: "dinner", name: "Dinner" }], 1));
    });

    it("does not save a name that did not change", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Rename Lunch" }));
      await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(mocks.api.saveSlots).not.toHaveBeenCalled();
    });

    it("moves a slot dragged by its handle", async () => {
      const restore = stubSortableLayout();
      try {
        renderPage();
        await dragWithKeyboard(screen.getByRole("button", { name: "Drag to reorder Dinner" }), -1);
        await waitFor(() => expect(mocks.api.saveSlots).toHaveBeenCalledWith([{ id: "breakfast", name: "Breakfast" }, { id: "dinner", name: "Dinner" }, { id: "lunch", name: "Lunch" }], 1));
      } finally {
        restore();
      }
    });

    it("has no up and down buttons any more", () => {
      renderPage();
      expect(screen.queryByRole("button", { name: /up$|down$/ })).toBeNull();
    });

    it("warns before removing a slot with its meals", async () => {
      renderPage();
      await userEvent.click(await removeRow("Lunch"));
      const dialog = await screen.findByRole("alertdialog");
      expect(within(dialog).getByText(/removed with it/)).toBeTruthy();
      await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
      await waitFor(() => expect(mocks.api.saveSlots).toHaveBeenCalledWith([{ id: "breakfast", name: "Breakfast" }, { id: "dinner", name: "Dinner" }], 1));
    });

    it("loads the plan again when the slots changed on another device", async () => {
      mocks.api.saveSlots.mockRejectedValue(new ApiRequestError(409, "plan_changed", "changed"));
      renderPage();
      await userEvent.click(await removeRow("Lunch"));
      await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
      await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("The slots were changed on another device. Check them and try again."));
      expect(mocks.plan.reload).toHaveBeenCalled();
    });

    it("has no remove row for a new slot", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Add slot" }));
      expect(within(await screen.findByRole("dialog")).queryByRole("option")).toBeNull();
    });

    it("offers no more slots than a plan can have", () => {
      mocks.plan.plan = makePlan({ slots: Array.from({ length: maxSlots }, (_, position) => ({ id: `s${position}`, name: `Slot ${position}`, key: null, position })) });
      renderPage();
      expect((screen.getByRole("button", { name: "Add slot" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("keeps the last slot", async () => {
      mocks.plan.plan = makePlan({ slots: [{ id: "breakfast", name: "Breakfast", key: "breakfast", position: 0 }] });
      renderPage();
      expect((await removeRow("Breakfast")).getAttribute("aria-disabled")).toBe("true");
    });
  });

  it("saves how many days ahead to fill", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /Increase/ }));
    await waitFor(() => expect(mocks.api.saveFillDays).toHaveBeenCalledWith(8));
  });

  it("turns showing past days on and off, off by default", async () => {
    renderPage();
    const toggle = screen.getByRole("switch", { name: "Show past days" }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    await userEvent.click(toggle);
    await waitFor(() => expect(mocks.api.saveShowPastDays).toHaveBeenCalledWith(true));
    expect(mocks.plan.reload).toHaveBeenCalled();
  });

  it("shows using up ingredients in the planning card, on for a new plan, and turns it off", async () => {
    renderPage();
    const toggle = screen.getByRole("switch", { name: "Use up ingredients" }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    expect(screen.getByText("Prefers recipes that share fresh ingredients")).toBeTruthy();
    await userEvent.click(toggle);
    await waitFor(() => expect(mocks.api.saveUseUpIngredients).toHaveBeenCalledWith(false));
    expect(mocks.plan.reload).toHaveBeenCalled();
    cleanup();
    mocks.plan.plan = makePlan({ useUpIngredients: false });
    renderPage();
    expect((screen.getByRole("switch", { name: "Use up ingredients" }) as HTMLInputElement).checked).toBe(false);
  });

  it("shows the setting as on when the plan shows past days", () => {
    mocks.plan.plan = makePlan({ showPastDays: true });
    renderPage();
    expect((screen.getByRole("switch", { name: "Show past days" }) as HTMLInputElement).checked).toBe(true);
  });

  describe("time zone", () => {
    const inHouseholdOf = (userId: string) => makePlan({ household: { id: "h1", name: "Home", manager: { userId, displayName: "Mona" } } });

    it("shows a member the zone of the household's manager, with nothing to press", () => {
      mocks.plan.plan = inHouseholdOf("u2");
      renderPage();
      expect(screen.getByText(/^Berlin \(GMT\+[12]\)$/)).toBeTruthy();
      expect(screen.getByText("Follows Mona's time zone")).toBeTruthy();
      expect(screen.queryByRole("option", { name: /Time zone/ })).toBeNull();
    });

    it.each([["the user of a personal plan", makePlan()], ["the manager of a household", inHouseholdOf("u1")]])("lets %s change their own zone, and reloads the plan", async (_who, plan) => {
      mocks.plan.plan = plan;
      renderPage();
      await userEvent.click(screen.getByRole("option", { name: /Time zone/ }));
      const dialog = await screen.findByRole("dialog");
      await userEvent.click(within(dialog).getByRole("button", { name: /Time zone/ }));
      await userEvent.click(await screen.findByRole("option", { name: /^London \(GMT/ }));
      await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ timezone: "Europe/London" }));
      await waitFor(() => expect(mocks.plan.reload).toHaveBeenCalled());
      expect(mocks.refresh).toHaveBeenCalled();
      expect(mocks.toast.success).toHaveBeenCalledWith("Time zone changed");
    });

    it("keeps the dialog open and tells when saving fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.updatePreferences.mockRejectedValue(new Error("down"));
      renderPage();
      await userEvent.click(screen.getByRole("option", { name: /Time zone/ }));
      const dialog = await screen.findByRole("dialog");
      await userEvent.click(within(dialog).getByRole("button", { name: /Time zone/ }));
      await userEvent.click(await screen.findByRole("option", { name: /^London \(GMT/ }));
      await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(mocks.plan.reload).not.toHaveBeenCalled();
    });
  });

  describe("calendar feed", () => {
    const url = "https://recipes.example.org/calendar/abc.ics";
    const feedSwitch = async () => (await screen.findByRole("switch", { name: "Calendar feed" })) as HTMLInputElement;

    it("is turned on by its switch and then offers to copy the link", async () => {
      mocks.api.getCalendarFeed.mockResolvedValueOnce({ enabled: false, url: null, createdAt: null }).mockResolvedValue({ enabled: true, url, createdAt: null });
      renderPage();
      const toggle = await feedSwitch();
      expect(toggle.checked).toBe(false);
      expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Calendar feed options" })).toBeNull();
      await userEvent.click(toggle);
      await userEvent.click(await screen.findByRole("button", { name: "Copy link" }));
      expect(mocks.api.renewCalendarFeed).toHaveBeenCalledTimes(1);
      expect(mocks.copy).toHaveBeenCalledWith(url, expect.anything());
      expect((await feedSwitch()).checked).toBe(true);
    });

    const confirm = async (title: string, button: string) =>
      userEvent.click(within(await screen.findByRole("alertdialog", { name: title })).getByRole("button", { name: button }));

    it("renews the link from its menu and is turned off by its switch, asking first", async () => {
      mocks.api.getCalendarFeed.mockResolvedValue({ enabled: true, url, createdAt: null });
      renderPage();
      await userEvent.click(await screen.findByRole("button", { name: "Calendar feed options" }));
      await userEvent.click(await screen.findByRole("option", { name: "Renew link" }));
      await confirm("Renew the link?", "Cancel");
      expect(mocks.api.renewCalendarFeed).not.toHaveBeenCalled();
      await userEvent.click(await screen.findByRole("button", { name: "Calendar feed options" }));
      await userEvent.click(await screen.findByRole("option", { name: "Renew link" }));
      await confirm("Renew the link?", "Renew link");
      await waitFor(() => expect(mocks.api.renewCalendarFeed).toHaveBeenCalledTimes(1));
      expect(mocks.api.disableCalendarFeed).not.toHaveBeenCalled();
      await userEvent.click(await feedSwitch());
      await confirm("Turn off the calendar feed?", "Cancel");
      expect(mocks.api.disableCalendarFeed).not.toHaveBeenCalled();
      expect((await feedSwitch()).checked).toBe(true);
      await userEvent.click(await feedSwitch());
      await confirm("Turn off the calendar feed?", "Turn off");
      await waitFor(() => expect(mocks.api.disableCalendarFeed).toHaveBeenCalled());
    });

    it("asks to renew a link that cannot be shown any more", async () => {
      mocks.api.getCalendarFeed.mockResolvedValue({ enabled: true, url: null, createdAt: "2026-12-16T10:00:00.000Z" });
      renderPage();
      expect(await screen.findByText(/cannot be shown any more/)).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Renew link" }));
      await confirm("Renew the link?", "Renew link");
      expect(mocks.api.renewCalendarFeed).toHaveBeenCalled();
    });
  });
});
