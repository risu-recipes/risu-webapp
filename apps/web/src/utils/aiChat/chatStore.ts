import type { AiMessage, AttachedRecipe, ChatMessage, UserMessage } from "./aiChat";
import type { PlanRequest, SuggestedMeal } from "./aiPlan";
import { useSyncExternalStore } from "react";
import { chatWithAi, planWithAi } from "@/api/ai";
import { getRecipe } from "@/api/recipes";
import { i18n } from "@/i18n/i18n";
import { apiErrorMessage } from "../apiErrorMessage";
import { readRecord, removeStored, writeJson } from "../deviceStorage";
import { generateId } from "../idUtils";
import { attachedRecipe, chatRequest, isAttachedRecipe, isChatMessage, toAiMessage } from "./aiChat";
import { isAboutPlan, planInput, swapMeal, toPlanMessage } from "./aiPlan";
import { clearPlanChoice } from "./planChoice";

const storageKey = "risu.aiChat";
/** Recipes make messages large, and a browser stores only a few megabytes */
const maxMessages = 60;

export interface ChatState {
  messages: ChatMessage[];
  /** Goes with the next message */
  attached: AttachedRecipe | null;
  text: string;
  /** Shows the options for filling the meal plan; the next message then fills it */
  isPlanning: boolean;
  /** Shown as sent, but part of the chat only once it is answered */
  waiting: UserMessage | null;
  problem: string | null;
  /** Grows with every request that ended, as each may count towards the limit */
  asked: number;
}

const empty: ChatState = { messages: [], attached: null, text: "", isPlanning: false, waiting: null, problem: null, asked: 0 };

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
  return { ...empty, messages, attached: attached ?? waiting?.attached ?? null, text: waiting?.text ?? "", isPlanning: waiting?.plan !== undefined };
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

export const attachToChat = (attached: AttachedRecipe | null) => change({ attached, isPlanning: false });

export const planInChat = (isPlanning = true) => change({ isPlanning, attached: null });

/** What was sent comes back, before what was typed meanwhile */
function takeBack({ text, attached, plan }: UserMessage, problem: string | null) {
  const { text: typed, attached: next, isPlanning, asked } = read();
  change({ waiting: null, problem, text: [text, typed].filter(Boolean).join("\n"), attached: next ?? attached ?? null, isPlanning: isPlanning || plan !== undefined, asked: asked + 1 });
}

interface Attachments {
  /** Made ready only when sent, which takes a moment */
  files?: { count: number; load: () => Promise<Blob[]> };
  plan?: PlanRequest;
}

/** Changes to suggested meals go where those came from */
async function askAi(talk: ChatMessage[], load: () => Promise<Blob[]>, signal: AbortSignal): Promise<(latest: ChatMessage[]) => AiMessage> {
  const message = talk.at(-1) as UserMessage;
  const isChangingPlan = !message.attached && message.files === 0 && isAboutPlan(talk.slice(0, -1));
  const plan = message.plan || isChangingPlan ? planInput(talk) : null;
  if (plan) {
    const answer = await planWithAi(plan, signal);
    return (latest) => toPlanMessage(answer, latest);
  }
  const files = await load();
  signal.throwIfAborted();
  const answer = await chatWithAi(chatRequest(talk), files, signal);
  return (latest) => toAiMessage(answer, latest);
}

/** True once there is an answer */
export async function sendToAi(text: string, { files = { count: 0, load: async () => [] }, plan }: Attachments = {}): Promise<boolean> {
  const { messages, attached, waiting, text: typed } = read();
  if (waiting) return false;
  const message: UserMessage = { id: generateId(), role: "user", text: text.trim(), files: files.count, ...(attached ? { attached } : {}), ...(plan ? { plan } : {}) };
  const controller = new AbortController();
  request = controller;
  change({ waiting: message, attached: null, isPlanning: false, text: typed === text ? "" : typed, problem: null });
  try {
    const talk = [...messages, message];
    const toMessage = await askAi(talk, files.load, controller.signal);
    if (controller.signal.aborted) return false;
    // A recipe of the talk may have been saved meanwhile; its changes then go on from there
    const now = read();
    const latest = talk.map((said) => now.messages.find(({ id }) => id === said.id) ?? said);
    change({ messages: [...now.messages, message, toMessage(latest)], waiting: null, asked: now.asked + 1 });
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
  const { messages, attached, text, isPlanning } = read();
  change(empty);
  return () => {
    request?.abort();
    change({ ...empty, messages, attached, text, isPlanning });
  };
}

const changeAnswer = (messageId: string, changed: (message: AiMessage) => AiMessage) =>
  change({ messages: read().messages.map((message) => (message.id === messageId && message.role === "assistant" ? changed(message) : message)) });

export const markSaved = (messageId: string, saved: AttachedRecipe) =>
  changeAnswer(messageId, (message) => (message.recipe ? { ...message, recipe: { ...message.recipe, saved } } : message));

export const swapInPlan = (messageId: string, meal: SuggestedMeal) => changeAnswer(messageId, (message) => (message.plan ? { ...message, plan: swapMeal(message.plan, meal) } : message));

export const markPlanAdded = (messageId: string, isAdded: boolean) => changeAnswer(messageId, (message) => (message.plan ? { ...message, plan: { ...message.plan, isAdded } } : message));

export const markActionDone = (messageId: string, actionId: string) =>
  changeAnswer(messageId, (message) => ({ ...message, actions: message.actions?.map((action) => (action.id === actionId ? { ...action, isDone: true } : action)) }));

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
  clearPlanChoice();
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
