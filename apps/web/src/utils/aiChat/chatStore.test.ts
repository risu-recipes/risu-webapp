import type { AiChatAnswer } from "@risu/shared/ai";
import type { AiSuggestedAction } from "@risu/shared/aiActions";
import type { RecipeDraft } from "@/models/recipe";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { getDefaultRecipe } from "@/models/recipe";
import { makeOverview, makeRecipe } from "@/test/recipeFixtures";
import { attachedRecipe, isOutdated } from "./aiChat";
import { attachToChat, clearChat, markActionDone, markSaved, markSavedAs, sendToAi, setChatText, startNewChat, stopAi, useChat } from "./chatStore";

const mocks = vi.hoisted(() => ({ chatWithAi: vi.fn(), getRecipe: vi.fn() }));
vi.mock("@/api/recipes", () => ({ getRecipe: mocks.getRecipe }));
vi.mock("@/api/ai", () => ({ chatWithAi: mocks.chatWithAi }));

const draft = (title: string): RecipeDraft => ({ ...getDefaultRecipe(), title });
const answer = (patch: Partial<AiChatAnswer> = {}): AiChatAnswer => ({ text: "Sure", recipe: null, found: [], actions: [], ...patch });
const stew = attachedRecipe(makeRecipe({ id: "r1", title: "Stew" }), "u1");
const sent = (index: number) => mocks.chatWithAi.mock.calls[index]![0];

const chat = () => renderHook(() => useChat()).result;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  act(() => clearChat());
  mocks.chatWithAi.mockResolvedValue(answer());
});

describe("the AI chat", () => {
  it("sends the talk so far and keeps it on the device", async () => {
    const state = chat();
    await act(() => sendToAi(" Hi "));
    await act(() => sendToAi("And now?"));
    expect(sent(1)).toEqual({ messages: [{ role: "user", text: "Hi" }, { role: "assistant", text: "Sure" }, { role: "user", text: "And now?" }], shownRecipeIds: [], actions: [] });
    expect(state.current.messages).toHaveLength(4);
    expect(JSON.parse(localStorage.getItem("risu.aiChat")!).messages).toHaveLength(4);
    act(() => clearChat());
    expect(localStorage.getItem("risu.aiChat")).toBeNull();
  });

  it("goes on from the last draft, and from the saved version once it is saved", async () => {
    const state = chat();
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: draft("Soup"), isNew: true } }));
    await act(() => sendToAi("Soup"));
    await act(() => sendToAi("Milder"));
    expect(sent(1).recipe.title).toBe("Soup");
    act(() => markSaved(state.current.messages[1]!.id, stew));
    await act(() => sendToAi("Hotter"));
    expect(sent(2).recipe.title).toBe("Stew");
  });

  it("remembers suggested changes, what became of them, and the recipes it showed", async () => {
    const state = chat();
    const milk: AiSuggestedAction = { input: { items: [{ name: "Milk" }] }, facts: { tool: "add_shopping_items", items: [{ name: "Milk", amount: null, unit: "" }] }, unsuitable: ["milk"] };
    mocks.chatWithAi.mockResolvedValueOnce(answer({ actions: [milk, milk], found: [makeOverview({ id: "r7" }), makeOverview({ id: "r8" })] }));
    await act(() => sendToAi("Add milk"));
    const said = state.current.messages[1]!;
    act(() => markActionDone(said.id, said.role === "assistant" ? said.actions![1]!.id : ""));
    await act(() => sendToAi("Thanks"));
    expect(sent(1)).toMatchObject({ shownRecipeIds: ["r7", "r8"] });
    expect(sent(1).actions).toEqual([{ facts: milk.facts, isDone: false }, { facts: milk.facts, isDone: true }]);
    act(() => attachToChat(stew));
    await act(() => sendToAi("Milder"));
    expect(sent(2)).toMatchObject({ recipeId: "r1", shownRecipeIds: [], actions: [] });
  });

  it("starts over with an attached recipe and compares its changes with the stored one", async () => {
    const state = chat();
    await act(() => sendToAi("Hi"));
    act(() => attachToChat(stew));
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: { ...stew.content, title: "Mild stew" }, isNew: false } }));
    await act(() => sendToAi("Milder"));
    expect(sent(1).messages).toEqual([{ role: "user", text: "Milder" }]);
    expect(state.current.attached).toBeNull();
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: { ...stew.content, title: "Mild stew for two" }, isNew: false } }));
    await act(() => sendToAi("For two"));
    expect(sent(2).recipe.title).toBe("Mild stew");
    const { messages } = state.current;
    expect(messages.at(-1)).toMatchObject({ recipe: { of: { content: { title: "Stew" } } } });
    expect(isOutdated(messages, messages.at(-3)!.id)).toBe(true);
    expect(isOutdated(messages, messages.at(-1)!.id)).toBe(false);
  });

  it("shows no changes when the AI repeats the recipe", async () => {
    const state = chat();
    act(() => attachToChat(stew));
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: stew.content, isNew: false } }));
    await act(() => sendToAi("Milder"));
    expect(state.current.messages.at(-1)).not.toHaveProperty("recipe");
  });

  it("gives the message back when it fails", async () => {
    const state = chat();
    act(() => attachToChat(stew));
    act(() => setChatText("Milder"));
    mocks.chatWithAi.mockRejectedValueOnce(new ApiRequestError(422, "ai_busy", "busy"));
    await act(() => sendToAi("Milder"));
    expect(state.current).toMatchObject({ messages: [], waiting: null, text: "Milder", attached: { id: "r1" }, problem: expect.stringContaining("overloaded") });
  });

  it("can be stopped, and a late answer changes nothing", async () => {
    const state = chat();
    let finish = (_answer: AiChatAnswer) => {};
    mocks.chatWithAi.mockReturnValueOnce(new Promise((resolve) => {
      finish = resolve;
    }));
    let sending: Promise<boolean>;
    await act(async () => {
      sending = sendToAi("Soup");
    });
    expect(state.current.waiting?.text).toBe("Soup");
    expect(await sendToAi("Again")).toBe(false);
    act(() => stopAi());
    expect(mocks.chatWithAi.mock.calls[0]![2].aborted).toBe(true);
    await act(async () => {
      finish(answer());
      expect(await sending).toBe(false);
    });
    expect(state.current).toMatchObject({ messages: [], text: "Soup", waiting: null, problem: null });
  });

  it("keeps what was typed while waiting when the message comes back", async () => {
    const state = chat();
    mocks.chatWithAi.mockReturnValueOnce(new Promise(() => {}));
    act(() => setChatText("Soup"));
    await act(async () => void sendToAi("Soup"));
    act(() => setChatText("with leek"));
    act(() => stopAi());
    expect(state.current.text).toBe("Soup\nwith leek");
  });

  it("goes on from a card that was saved while the next answer was on its way", async () => {
    const state = chat();
    const milder = { ...stew.content, title: "Mild stew" };
    act(() => attachToChat(stew));
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: milder, isNew: false } }));
    await act(() => sendToAi("Milder"));
    let finish = (_answer: AiChatAnswer) => {};
    mocks.chatWithAi.mockReturnValueOnce(new Promise((resolve) => {
      finish = resolve;
    }));
    await act(async () => void sendToAi("For two"));
    mocks.getRecipe.mockResolvedValue(makeRecipe({ id: "r1", title: "Mild stew", updatedAt: "2026-05-05T00:00:00.000Z" }));
    await act(() => markSavedAs(state.current.messages[1]!.id, "r1", "u1"));
    await act(async () => finish(answer({ recipe: { content: { ...milder, title: "Mild stew for two" }, isNew: false } })));
    expect(state.current.messages.at(-1)).toMatchObject({ recipe: { of: { updatedAt: "2026-05-05T00:00:00.000Z", content: { title: "Mild stew" } } } });
  });

  it("never changes who sees a stored recipe or its rating", async () => {
    const state = chat();
    act(() => attachToChat(stew));
    mocks.chatWithAi.mockResolvedValueOnce(answer({ recipe: { content: { ...stew.content, title: "Mild", visibility: "public", rating: 1 }, isNew: false } }));
    await act(() => sendToAi("Milder"));
    expect(state.current.messages.at(-1)).toMatchObject({ recipe: { content: { title: "Mild", visibility: stew.content.visibility, rating: stew.content.rating } } });
  });

  it("follows other tabs, and forgets the chat when one signs out", async () => {
    const state = chat();
    await act(() => sendToAi("Hi"));
    const fromTab = (value: string | null) => act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "risu.aiChat", newValue: value })));
    const other = JSON.stringify({ messages: [...state.current.messages, { id: "m9", role: "user", text: "From the other tab", files: 0 }], attached: stew });
    localStorage.setItem("risu.aiChat", other);
    fromTab(other);
    expect(state.current.messages).toHaveLength(3);
    expect(state.current.attached?.id).toBe("r1");
    mocks.chatWithAi.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => void sendToAi("Secret"));
    localStorage.removeItem("risu.aiChat");
    fromTab(null);
    expect(state.current).toMatchObject({ messages: [], attached: null, waiting: null, text: "" });
    expect(mocks.chatWithAi.mock.calls[1]![2].aborted).toBe(true);
    expect(localStorage.getItem("risu.aiChat")).toBeNull();
  });

  it("drops the oldest messages when the storage is full", async () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (value.includes("First")) throw new DOMException("full", "QuotaExceededError");
      setItem.call(this, key, value);
    });
    await act(() => sendToAi("First"));
    await act(() => sendToAi("Second"));
    vi.mocked(Storage.prototype.setItem).mockRestore();
    const { messages } = JSON.parse(localStorage.getItem("risu.aiChat")!);
    expect(messages.map(({ text }: { text: string }) => text)).toEqual(["Second", "Sure"]);
  });

  describe("after a reload", () => {
    const reloaded = async (stored: unknown) => {
      localStorage.setItem("risu.aiChat", JSON.stringify(stored));
      vi.resetModules();
      const store = await import("./chatStore");
      const { result } = renderHook(() => store.useChat());
      return result.current;
    };

    it("gives a message back that was still waiting", async () => {
      const waiting = { id: "m1", role: "user", text: "Milder", files: 0, attached: stew };
      expect(await reloaded({ messages: [], attached: null, waiting })).toMatchObject({ messages: [], waiting: null, text: "Milder", attached: { id: "r1" } });
    });

    it("leaves out what it cannot read", async () => {
      const hi = { id: "m1", role: "user", text: "Hi", files: 0 };
      const messages = [hi, null, { id: "m2", role: "assistant", text: "No list" }, { id: "m3", role: "assistant", text: "", found: [], recipe: { content: { title: "Half" } } }, { id: "m4", role: "assistant", text: "", found: [], actions: [{ id: "a", isDone: false, input: {}, facts: { tool: "gone" } }] }];
      expect(await reloaded({ messages, attached: { id: "r1" }, waiting: 3 })).toMatchObject({ messages: [hi], attached: null, text: "" });
      expect(await reloaded({ messages: "none" })).toMatchObject({ messages: [], attached: null });
    });
  });

  it("brings the old chat back after starting a new one", async () => {
    const state = chat();
    await act(() => sendToAi("Hi"));
    let undo = () => {};
    act(() => {
      undo = startNewChat();
    });
    expect(state.current.messages).toEqual([]);
    act(() => undo());
    expect(state.current.messages).toHaveLength(2);
  });
});
