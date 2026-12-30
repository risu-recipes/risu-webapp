import type { AiChatAnswer } from "@risu/shared/ai";
import type { RecipeDraft } from "@/models/recipe";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { getDefaultRecipe } from "@/models/recipe";
import { makeRecipe } from "@/test/recipeFixtures";
import { attachedRecipe, isOutdated } from "./aiChat";
import { attachToChat, clearChat, markSaved, sendToAi, setChatText, startNewChat, stopAi, useChat } from "./chatStore";

const mocks = vi.hoisted(() => ({ chatWithAi: vi.fn() }));
vi.mock("@/api/ai", () => ({ chatWithAi: mocks.chatWithAi }));

const draft = (title: string): RecipeDraft => ({ ...getDefaultRecipe(), title });
const answer = (patch: Partial<AiChatAnswer> = {}): AiChatAnswer => ({ text: "Sure", recipe: null, found: [], ...patch });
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
    expect(sent(1)).toEqual({ messages: [{ role: "user", text: "Hi" }, { role: "assistant", text: "Sure" }, { role: "user", text: "And now?" }] });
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
    expect(state.current).toMatchObject({ messages: [], waiting: null, text: "Milder", attached: { id: "r1" }, problem: "The AI provider is busy or has a problem. Try again later." });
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
