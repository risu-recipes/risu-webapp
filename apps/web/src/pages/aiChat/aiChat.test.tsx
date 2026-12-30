import type { AiAvailability, AiChatAnswer } from "@risu/shared/ai";
import type { AiAction, AiSuggestedAction } from "@risu/shared/aiActions";
import type { RecipeDraft } from "@/models/recipe";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeOverview, makeRecipe } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { attachedRecipe } from "@/utils/aiChat/aiChat";
import { attachToChat, clearChat } from "@/utils/aiChat/chatStore";
import { AiChat } from "./aiChat";
import { ChatRecipe } from "./chatRecipe";

const mocks = vi.hoisted(() => ({
  getAi: vi.fn(),
  chatWithAi: vi.fn(),
  runAiAction: vi.fn(),
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  getRecipe: vi.fn(),
  copyRecipe: vi.fn(),
  compressForReading: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), danger: vi.fn(), close: vi.fn() }),
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false }) }));
vi.mock("@/api/ai", () => ({ getAi: mocks.getAi, chatWithAi: mocks.chatWithAi, runAiAction: mocks.runAiAction }));
vi.mock("@/api/recipes", () => ({ createRecipe: mocks.createRecipe, updateRecipe: mocks.updateRecipe, getRecipe: mocks.getRecipe }));
vi.mock("@/api/saved", () => ({ copyRecipe: mocks.copyRecipe }));
vi.mock("@/api/categories", () => ({ listCategories: vi.fn(async () => []) }));
vi.mock("@/utils/photos/compressImage", () => ({ compressForReading: mocks.compressForReading }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

type Available = Extract<AiAvailability, { available: true }>;
const ai: Available = { available: true, provider: "openai", readsImages: true, readsPdf: true, monthlyLimit: 100, used: 3 };

const content: Partial<RecipeDraft> = {
  title: "Leek pasta",
  difficulty: 1,
  prepTime: 1500,
  amountsTo: { amount: 2, unit: "servings" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "leek", amount: 2, unit: "" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Fry the leek.", ingredientRefs: ["i1"] }] }],
};
const stored = makeRecipe({ ...content, id: "r1", updatedAt: "2026-01-02T00:00:00.000Z" });
const mine = attachedRecipe(stored, "u1");
const leos = attachedRecipe(makeRecipe({ ...stored, owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public" }), "u1");
const changed: RecipeDraft = { ...mine.content, ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "onions", amount: 3, unit: "" }] }] };
const answer = (patch: Partial<AiChatAnswer> = {}): AiChatAnswer => ({ text: "Here you go.", recipe: null, found: [], actions: [], ...patch });

const renderChat = async () => {
  const page = renderWithProviders(<AiChat />, { route: "/ai-chat", path: "/ai-chat", otherRoutes: { "/edit/:id": "Editor", "/recipe/:id": "Recipe page", "/shopping-list": "Shopping list page", "/ai-chat/recipe/:messageId": "Editor" } });
  await screen.findByRole("heading", { name: "AI chat" });
  return page;
};
const field = () => screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Message" });
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const say = async (text: string) => userEvent.type(await field(), `${text}{Enter}`);
/** Attached, asked and answered with a change */
const changeRecipe = async (recipe = mine) => {
  act(() => attachToChat(recipe));
  mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: { ...changed, visibility: recipe.content.visibility }, isNew: false } }));
  const page = await renderChat();
  await say("Without leek");
  await screen.findByText("3 onions");
  return page;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  window.scrollTo = vi.fn();
  URL.createObjectURL = vi.fn(() => "blob:page");
  URL.revokeObjectURL = vi.fn();
  act(() => clearChat());
  mocks.getAi.mockResolvedValue(ai);
  mocks.chatWithAi.mockResolvedValue(answer());
  mocks.compressForReading.mockImplementation(async () => new Blob(["small"]));
});

describe("aI chat", () => {
  it("starts with ideas and says who receives the texts", async () => {
    await renderChat();
    expect(await screen.findByRole("heading", { name: "What are you cooking?" })).toBeTruthy();
    expect(screen.getByText("Texts and photos are sent to OpenAI.")).toBeTruthy();
    await userEvent.click(screen.getByRole("option", { name: "Invent something with leek" }));
    expect(await screen.findByText("Here you go.")).toBeTruthy();
    expect(mocks.chatWithAi.mock.calls[0]![0].messages).toEqual([{ role: "user", text: "Invent something with leek" }]);
    expect(screen.queryByRole("heading", { name: "What are you cooking?" })).toBeNull();
  });

  it("makes a suggested change only after a tap, once, and shows where it went", async () => {
    const milk: AiAction = { input: { items: [{ name: "Milk", amount: 2, unit: "l" }] }, facts: { tool: "add_shopping_items", items: [{ name: "Milk", amount: 2, unit: "l" }, { name: "Salt", amount: null, unit: "" }] } };
    const cooked: AiAction = { input: { id: "r1" }, facts: { tool: "mark_cooked", title: "Stew", cookedAt: null } };
    mocks.chatWithAi.mockResolvedValueOnce(answer({ text: "Two things.", actions: [{ ...milk, unsuitable: [] }, { ...cooked, unsuitable: [] }] }));
    await renderChat();
    await say("Add milk and salt");
    const card = await screen.findByRole("group", { name: "Add to shopping list" });
    expect(card.textContent).toContain("2 l Milk\nSalt");
    expect(mocks.runAiAction).not.toHaveBeenCalled();
    mocks.runAiAction.mockRejectedValueOnce(new ApiRequestError(409, "ai_action_outdated", "changed"));
    await userEvent.click(within(card).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Something has changed in the meantime. Ask again."));
    mocks.runAiAction.mockRejectedValueOnce(new ApiRequestError(404, "not_found", "gone"));
    await userEvent.click(within(card).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledTimes(2));
    expect(mocks.toast.danger).toHaveBeenLastCalledWith("Something has changed in the meantime. Ask again.");
    await userEvent.click(within(card).getByRole("button", { name: "Add" }));
    expect((await within(card).findByRole("status")).textContent).toBe("On your shopping list");
    expect(mocks.runAiAction).toHaveBeenLastCalledWith(milk);
    expect(within(card).queryByRole("button")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Mark as cooked" })).getByRole("button", { name: "Mark as cooked" })).toBeTruthy();
    await userEvent.click(within(card).getByRole("link", { name: "Open shopping list" }));
    expect(await screen.findByText("Shopping list page")).toBeTruthy();
  });

  it("warns when a meal to plan does not suit everyone", async () => {
    const steak: AiSuggestedAction = {
      input: {},
      facts: { tool: "add_meal_plan_entry", title: "Steak", servings: null, to: { date: "2027-03-05", slot: { name: "Dinner", key: null } }, replaces: null },
      unsuitable: ["meat"],
    };
    mocks.chatWithAi.mockResolvedValueOnce(answer({ actions: [steak, { ...steak, unsuitable: [] }] }));
    await renderChat();
    await say("Plan steak");
    const [first, second] = await screen.findAllByRole("group", { name: "Add to meal plan" });
    expect(within(first!).getByText("Does not suit everyone")).toBeTruthy();
    expect(within(first!).getByText("Meat")).toBeTruthy();
    expect(within(second!).queryByText("Does not suit everyone")).toBeNull();
  });

  it("hides photos when the model cannot read them", async () => {
    mocks.getAi.mockResolvedValue({ ...ai, readsImages: false, readsPdf: false });
    await renderChat();
    await field();
    expect(screen.queryByRole("option", { name: "Turn a photo into a recipe" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Add photos/ })).toBeNull();
  });

  it("sends a photo without words, and keeps it when that fails", async () => {
    await renderChat();
    await field();
    await userEvent.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, new File(["x"], "page.jpg", { type: "image/jpeg" }));
    mocks.chatWithAi.mockRejectedValueOnce(new ApiRequestError(422, "ai_busy", "busy"));
    await userEvent.click(button("Send"));
    expect((await screen.findByRole("alert")).textContent).toContain("overloaded");
    expect(screen.getByRole("img", { name: "Page 1" })).toBeTruthy();
    await userEvent.click(button("Send"));
    expect(await screen.findByText("1 photo or file")).toBeTruthy();
    expect(mocks.chatWithAi.mock.calls[1]![1]).toHaveLength(1);
    expect(screen.queryByRole("img", { name: "Page 1" })).toBeNull();
  });

  it("stops asking and gives the message back", async () => {
    mocks.chatWithAi.mockReturnValueOnce(new Promise(() => {}));
    await renderChat();
    await say("Soup");
    expect(screen.getByText("Thinking…")).toBeTruthy();
    await userEvent.click(button("Stop"));
    expect((await field()).value).toBe("Soup");
    expect(screen.queryByText("Thinking…")).toBeNull();
  });

  it("ignores the second tap of a double tap, as Send and Stop share a place", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      mocks.chatWithAi.mockReturnValue(new Promise(() => {}));
      await renderChat();
      await userEvent.type(await field(), "Soup");
      await userEvent.dblClick(button("Send"));
      expect(screen.getByText("Thinking…")).toBeTruthy();
      vi.advanceTimersByTime(1000);
      await userEvent.dblClick(button("Stop"));
      expect((await field()).value).toBe("Soup");
      expect(screen.queryByText("Thinking…")).toBeNull();
      expect(mocks.chatWithAi).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves a new recipe once and then links to it", async () => {
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: mine.content, isNew: true } }));
    mocks.createRecipe.mockRejectedValueOnce(new ApiRequestError(0, "network", "lost"));
    mocks.createRecipe.mockResolvedValueOnce({ recipe: stored, isNew: true });
    const { router } = await renderChat();
    await say("Something with leek");
    expect(await screen.findByText("2 servings · 25 min · Easy")).toBeTruthy();
    expect(screen.getByText("1 ingredient · 1 step")).toBeTruthy();
    await userEvent.click(button("Save recipe"));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledTimes(1));
    await userEvent.click(button("Save recipe"));
    await userEvent.click(await screen.findByRole("link", { name: "Open recipe" }));
    expect(router.state.location.pathname).toBe("/recipe/r1");
    const [[, first], [, second]] = mocks.createRecipe.mock.calls as [[unknown, string], [unknown, string]];
    expect(first).toBe(second);
  });

  it("shows what changes in an own recipe and saves it over the version it started from", async () => {
    mocks.updateRecipe.mockResolvedValue({ ...stored, ...changed });
    await changeRecipe();
    expect(screen.getByText("2 leek").tagName).toBe("DEL");
    expect(screen.getByText("3 onions").tagName).toBe("INS");
    await userEvent.click(button("Save changes"));
    expect(await screen.findByRole("link", { name: "Open recipe" })).toBeTruthy();
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", changed, stored.updatedAt);
  });

  it("says so when the recipe was changed elsewhere", async () => {
    mocks.updateRecipe.mockRejectedValue(new ApiRequestError(409, "recipe_changed", "changed"));
    await changeRecipe();
    await userEvent.click(button("Save changes"));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith(expect.stringContaining("has changed in the meantime")));
    expect(button("Save changes")).toBeTruthy();
  });

  it("opens the changes in the editor", async () => {
    const { router } = await changeRecipe();
    await userEvent.click(button("Open in editor"));
    expect(router.state.location).toMatchObject({ pathname: "/edit/r1", state: { changed: { messageId: expect.any(String), recipe: changed, baseUpdatedAt: stored.updatedAt } } });
  });

  it("saves changes of somebody else's recipe as a private copy, and copies only once", async () => {
    mocks.copyRecipe.mockResolvedValue({ id: "copy1" });
    mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(0, "network", "lost"));
    mocks.updateRecipe.mockResolvedValueOnce({ ...stored, id: "copy1" });
    await changeRecipe(leos);
    expect(screen.getByText("Leek pasta by Leo")).toBeTruthy();
    expect(screen.getByText("The recipe of Leo stays as it is.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open in editor" })).toBeNull();
    await userEvent.click(button("Save as my copy"));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledTimes(1));
    await userEvent.click(button("Save as my copy"));
    expect((await screen.findByRole("link", { name: "Open recipe" })).getAttribute("href")).toBe("/recipe/copy1");
    expect(mocks.copyRecipe).toHaveBeenCalledTimes(1);
    expect(mocks.updateRecipe).toHaveBeenLastCalledWith("copy1", expect.objectContaining({ visibility: "private" }));
  });

  it("takes an attached recipe off the message again", async () => {
    act(() => attachToChat(mine));
    await renderChat();
    expect((await field()).placeholder).toBe("What should change?");
    await userEvent.click(button("Remove Leek pasta from the message"));
    expect((await field()).placeholder).toBe("Ask or describe");
  });

  it("links to recipes the AI found", async () => {
    mocks.chatWithAi.mockResolvedValueOnce(answer({ found: [makeOverview({ id: "r7", title: "Leek tart" })] }));
    await renderChat();
    await say("What do I have with leek?");
    expect(within(await screen.findByRole("log", { name: "AI chat" })).getByRole("link", { name: /Leek tart/ }).getAttribute("href")).toBe("/recipe/r7");
  });

  it("starts a new chat, which can be undone", async () => {
    await renderChat();
    await say("Hi");
    await screen.findByText("Here you go.");
    await userEvent.click(button("New chat"));
    expect(await screen.findByRole("heading", { name: "What are you cooking?" })).toBeTruthy();
    act(() => mocks.toast.mock.calls[0]![1].actionProps.onPress());
    expect(await screen.findByText("Here you go.")).toBeTruthy();
  });

  it("reads the limit again after every request, also a failed one", async () => {
    await renderChat();
    await field();
    mocks.chatWithAi.mockRejectedValueOnce(new ApiRequestError(422, "ai_busy", "busy"));
    mocks.getAi.mockResolvedValue({ ...ai, used: 100 });
    await say("Hi");
    expect(await screen.findByText("Your AI requests for this month are used up.")).toBeTruthy();
  });

  it("stops at the monthly limit", async () => {
    mocks.getAi.mockResolvedValue({ ...ai, used: 100 });
    await renderChat();
    await say("Hi");
    expect(screen.getByText("Your AI requests for this month are used up.")).toBeTruthy();
    expect(mocks.chatWithAi).not.toHaveBeenCalled();
  });

  it("says when there is no AI for this person", async () => {
    mocks.getAi.mockResolvedValue({ available: false });
    renderWithProviders(<AiChat />);
    expect(await screen.findByRole("heading", { name: "No AI for you here" })).toBeTruthy();
  });
});

describe("a recipe of the chat", () => {
  const renderRecipe = (id: string) => renderWithProviders(<ChatRecipe />, { route: `/ai-chat/recipe/${id}`, path: "/ai-chat/recipe/:messageId", otherRoutes: { "/ai-chat": "Chat", "/recipe/:id": "Recipe page" } });

  const openFromChat = async () => {
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: mine.content, isNew: true } }));
    const chat = await renderChat();
    await say("Something with leek");
    const id = (await screen.findByRole("link", { name: "Open in editor" })).getAttribute("href")!.split("/").at(-1)!;
    chat.unmount();
    return { id, ...renderRecipe(id) };
  };

  it("fills the editor and is saved once, and the chat knows", async () => {
    mocks.createRecipe.mockResolvedValue({ recipe: stored, isNew: true });
    mocks.getRecipe.mockResolvedValue(stored);
    const { id, router, unmount } = await openFromChat();
    expect(screen.getByDisplayValue("Fry the leek.")).toBeTruthy();
    await userEvent.click(button("Save recipe"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/recipe/r1"));
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.anything(), id);
    unmount();
    await renderChat();
    expect(await screen.findByRole("link", { name: "Open recipe" })).toBeTruthy();
  });

  it("is not saved over from its card when the chat could not learn that the editor saved it", async () => {
    mocks.createRecipe.mockResolvedValueOnce({ recipe: stored, isNew: true });
    mocks.getRecipe.mockRejectedValueOnce(new ApiRequestError(0, "network", "lost"));
    const { id, router, unmount } = await openFromChat();
    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(button("Save recipe"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/recipe/r1"));
    unmount();
    mocks.createRecipe.mockResolvedValueOnce({ recipe: { ...stored, title: "Leek pasta!" }, isNew: false });
    await renderChat();
    await userEvent.click(button("Save recipe"));
    expect((await screen.findByRole("link", { name: "Open recipe" })).getAttribute("href")).toBe("/recipe/r1");
    expect(mocks.createRecipe).toHaveBeenLastCalledWith(expect.anything(), id);
    expect(mocks.updateRecipe).not.toHaveBeenCalled();
  });

  it("asks before it is left only when something was changed, as the chat keeps the rest", async () => {
    const { id, router, unmount } = await openFromChat();
    await userEvent.click(button("Close without saving"));
    await waitFor(() => expect(router.state.location.pathname).not.toContain("/ai-chat/recipe"));
    unmount();
    renderRecipe(id);
    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(button("Close without saving"));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
  });

  it("goes back to the chat when it is no longer there", async () => {
    const { router } = renderRecipe("gone");
    await waitFor(() => expect(router.state.location.pathname).toBe("/ai-chat"));
  });
});
