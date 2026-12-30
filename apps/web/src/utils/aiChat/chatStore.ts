import type { AttachedRecipe, ChatMessage, UserMessage } from "./aiChat";
import { useSyncExternalStore } from "react";
import { chatWithAi } from "@/api/ai";
import { i18n } from "@/i18n/i18n";
import { apiErrorMessage } from "../apiErrorMessage";
import { readRecord, removeStored, writeJson } from "../deviceStorage";
import { generateId } from "../idUtils";
import { chatRequest, toAiMessage } from "./aiChat";

const storageKey = "risu.aiChat";
/** Recipes make messages large, and a browser stores only a few megabytes */
const maxMessages = 60;

export interface ChatState {
  messages: ChatMessage[];
  /** Goes with the next message */
  attached: AttachedRecipe | null;
  text: string;
  /** Shown as sent, but part of the chat only once it is answered */
  waiting: UserMessage | null;
  problem: string | null;
}

const empty: ChatState = { messages: [], attached: null, text: "", waiting: null, problem: null };

function stored(): ChatState {
  const { messages, attached } = readRecord<unknown>(storageKey);
  return { ...empty, messages: Array.isArray(messages) ? messages : [], attached: (attached as AttachedRecipe | undefined) ?? null };
}

/** The one chat of this device. Outside of React, so an answer still arrives after leaving the page */
let state: ChatState | null = null;
let request: AbortController | null = null;
const listeners = new Set<() => void>();

const read = (): ChatState => (state ??= stored());

function change(patch: Partial<ChatState>) {
  const messages = patch.messages?.slice(-maxMessages);
  state = { ...read(), ...patch, ...(messages ? { messages } : {}) };
  if (patch.messages || patch.attached !== undefined) writeJson(storageKey, { messages: state.messages, attached: state.attached });
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useChat = (): ChatState => useSyncExternalStore(subscribe, read);

export const setChatText = (text: string) => change({ text });

export const attachToChat = (attached: AttachedRecipe | null) => change({ attached });

/** What was typed comes back, to send it again */
function takeBack({ text, attached }: UserMessage, problem: string | null) {
  change({ waiting: null, problem, text: read().text || text, attached: read().attached ?? attached ?? null });
}

/** `files` are made ready only now, which takes a moment. True once there is an answer */
export async function sendToAi(text: string, files: { count: number; load: () => Promise<Blob[]> } = { count: 0, load: async () => [] }): Promise<boolean> {
  const { messages, attached, waiting } = read();
  if (waiting) return false;
  const message: UserMessage = { id: generateId(), role: "user", text: text.trim(), files: files.count, ...(attached ? { attached } : {}) };
  const controller = new AbortController();
  request = controller;
  change({ waiting: message, attached: null, text: "", problem: null });
  try {
    const sent = await files.load();
    if (controller.signal.aborted) return false;
    const talk = [...messages, message];
    const answer = await chatWithAi(chatRequest(talk), sent, controller.signal);
    if (controller.signal.aborted) return false;
    // A card may have been saved meanwhile
    change({ messages: [...read().messages, message, toAiMessage(answer, talk)], waiting: null });
    return true;
  } catch (error) {
    if (controller.signal.aborted) return false;
    console.error(error);
    takeBack(message, apiErrorMessage(error, i18n.t("ai:chat.failed")));
    return false;
  }
}

export function stopAi() {
  const { waiting } = read();
  request?.abort();
  if (waiting) takeBack(waiting, null);
}

/** Returns how to bring the old chat back */
export function startNewChat(): () => void {
  stopAi();
  const { messages, attached, text } = read();
  change(empty);
  return () => change({ messages, attached, text });
}

export function markSaved(messageId: string, saved: AttachedRecipe) {
  change({ messages: read().messages.map((message) => (message.id === messageId && message.role === "assistant" && message.recipe ? { ...message, recipe: { ...message.recipe, saved } } : message)) });
}

/** For the next account on this device */
export function clearChat() {
  request?.abort();
  state = empty;
  removeStored(storageKey);
  listeners.forEach((listener) => listener());
}
