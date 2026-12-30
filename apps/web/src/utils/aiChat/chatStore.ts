import type { AttachedRecipe, ChatMessage, UserMessage } from "./aiChat";
import { useSyncExternalStore } from "react";
import { chatWithAi } from "@/api/ai";
import { getRecipe } from "@/api/recipes";
import { i18n } from "@/i18n/i18n";
import { apiErrorMessage } from "../apiErrorMessage";
import { readRecord, removeStored, writeJson } from "../deviceStorage";
import { generateId } from "../idUtils";
import { attachedRecipe, chatRequest, isAttachedRecipe, isChatMessage, toAiMessage } from "./aiChat";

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
  /** Grows with every request that ended, as each may count towards the limit */
  asked: number;
}

const empty: ChatState = { messages: [], attached: null, text: "", waiting: null, problem: null, asked: 0 };

function stored(): Pick<ChatState, "messages" | "attached" | "waiting"> {
  const { messages, attached, waiting } = readRecord<unknown>(storageKey);
  return {
    messages: Array.isArray(messages) ? messages.filter(isChatMessage) : [],
    attached: isAttachedRecipe(attached) ? attached : null,
    waiting: isChatMessage(waiting) && waiting.role === "user" ? waiting : null,
  };
}

/** A message that was waiting when the page was closed comes back into the field */
function restored(): ChatState {
  const { messages, attached, waiting } = stored();
  return { ...empty, messages, attached: attached ?? waiting?.attached ?? null, text: waiting?.text ?? "" };
}

/** When the storage is full, the older half goes, so a reload does not bring back an old chat */
function store({ messages, attached, waiting }: ChatState) {
  let kept = messages;
  while (!writeJson(storageKey, { messages: kept, attached, waiting }) && kept.length > 0) kept = kept.slice(Math.ceil(kept.length / 2));
}

/** The one chat of this device. Outside of React, so an answer still arrives after leaving the page */
let state: ChatState | null = null;
let request: AbortController | null = null;
const listeners = new Set<() => void>();

const read = (): ChatState => (state ??= restored());

function change(patch: Partial<ChatState>) {
  const messages = patch.messages?.slice(-maxMessages);
  state = { ...read(), ...patch, ...(messages ? { messages } : {}) };
  if (patch.messages || patch.attached !== undefined || patch.waiting !== undefined) store(state);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useChat = (): ChatState => useSyncExternalStore(subscribe, read);

export const setChatText = (text: string) => change({ text });

export const attachToChat = (attached: AttachedRecipe | null) => change({ attached });

/** What was sent comes back, before what was typed meanwhile */
function takeBack({ text, attached }: UserMessage, problem: string | null) {
  const { text: typed, attached: next, asked } = read();
  change({ waiting: null, problem, text: [text, typed].filter(Boolean).join("\n"), attached: next ?? attached ?? null, asked: asked + 1 });
}

/** `files` are made ready only now, which takes a moment. True once there is an answer */
export async function sendToAi(text: string, files: { count: number; load: () => Promise<Blob[]> } = { count: 0, load: async () => [] }): Promise<boolean> {
  const { messages, attached, waiting, text: typed } = read();
  if (waiting) return false;
  const message: UserMessage = { id: generateId(), role: "user", text: text.trim(), files: files.count, ...(attached ? { attached } : {}) };
  const controller = new AbortController();
  request = controller;
  change({ waiting: message, attached: null, text: typed === text ? "" : typed, problem: null });
  try {
    const sent = await files.load();
    if (controller.signal.aborted) return false;
    const talk = [...messages, message];
    const answer = await chatWithAi(chatRequest(talk), sent, controller.signal);
    if (controller.signal.aborted) return false;
    // A recipe of the talk may have been saved meanwhile; its changes then go on from there
    const now = read();
    const latest = talk.map((said) => now.messages.find(({ id }) => id === said.id) ?? said);
    change({ messages: [...now.messages, message, toAiMessage(answer, latest)], waiting: null, asked: now.asked + 1 });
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
  return () => {
    request?.abort();
    change({ ...empty, messages, attached, text });
  };
}

export function markSaved(messageId: string, saved: AttachedRecipe) {
  change({ messages: read().messages.map((message) => (message.id === messageId && message.role === "assistant" && message.recipe ? { ...message, recipe: { ...message.recipe, saved } } : message)) });
}

/** For a suggestion that was saved elsewhere, such as in the editor */
export async function markSavedAs(messageId: string, recipeId: string, viewerId: string | undefined) {
  markSaved(messageId, attachedRecipe(await getRecipe(recipeId), viewerId));
}

function forgetChat() {
  request?.abort();
  state = empty;
  listeners.forEach((listener) => listener());
}

/** For the next account on this device */
export function clearChat() {
  removeStored(storageKey);
  forgetChat();
}

// Another tab wrote it; nothing there means that somebody signed out
window.addEventListener("storage", ({ key, newValue }) => {
  if (key !== null && key !== storageKey) return;
  if (newValue === null) {
    forgetChat();
  } else if (state) {
    const { messages, attached } = stored();
    state = { ...state, messages, attached };
    listeners.forEach((listener) => listener());
  }
});
