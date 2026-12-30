import type { AiChatAnswer, AiChatInput } from "@risu/shared/ai";
import type { Recipe, RecipeMeta, RecipeSummary } from "@risu/shared/recipe";
import type { SuggestedAction } from "./aiActions";
import type { PlanRequest, SuggestedPlan } from "./aiPlan";
import type { RecipeDraft } from "@/models/recipe";
import { aiChatMemory, aiChatMessages } from "@risu/shared/ai";
import { recipeInputSchema } from "@risu/shared/recipe";
import { generateId } from "../idUtils";
import { ownerName } from "../ownerName";
import { toRecipeInput } from "../recipeUtils/recipeInput";
import { isSuggestedAction } from "./aiActions";
import { isPlanRequest, isSuggestedPlan } from "./aiPlan";
import { recipeChanges } from "./recipeChanges";

/** A stored recipe the chat is about, as it was when it came in */
export interface AttachedRecipe extends Pick<RecipeMeta, "id" | "updatedAt" | "hasCover" | "coverPosition" | "imageVersion"> {
  /** Null for the person's own */
  ownerName: string | null;
  content: RecipeDraft;
}

export interface UserMessage {
  id: string;
  role: "user";
  text: string;
  /** How many photos and PDFs went with it; they are not kept */
  files: number;
  attached?: AttachedRecipe;
  /** Asks to fill the meal plan */
  plan?: PlanRequest;
}

/** A new recipe, or changes of the stored one in `of` */
export interface SuggestedRecipe {
  content: RecipeDraft;
  of?: AttachedRecipe;
  /** As stored after the person saved it */
  saved?: AttachedRecipe;
}

export interface AiMessage {
  id: string;
  role: "assistant";
  text: string;
  found: RecipeSummary[];
  recipe?: SuggestedRecipe;
  plan?: SuggestedPlan;
  actions?: SuggestedAction[];
}

export type ChatMessage = UserMessage | AiMessage;

/** What an older version of the app stored must not break the page */
export function isChatMessage(value: unknown): value is ChatMessage {
  const message = value as Partial<ChatMessage> | null;
  if (typeof message?.id !== "string" || typeof message.text !== "string") return false;
  if (message.role === "user") return (message.attached === undefined || isAttachedRecipe(message.attached)) && (message.plan === undefined || isPlanRequest(message.plan));
  if (message.role !== "assistant" || !Array.isArray(message.found) || (message.plan !== undefined && !isSuggestedPlan(message.plan))) return false;
  const { recipe, actions = [] } = message;
  if (!Array.isArray(actions) || !actions.every(isSuggestedAction)) return false;
  return recipe === undefined || (isDraft(recipe?.content) && [recipe.of, recipe.saved].every((stored) => stored === undefined || isAttachedRecipe(stored)));
}

export function isAttachedRecipe(value: unknown): value is AttachedRecipe {
  const recipe = value as Partial<AttachedRecipe> | null;
  return typeof recipe?.id === "string" && isDraft(recipe.content);
}

const isDraft = (value: unknown): value is RecipeDraft => recipeInputSchema.safeParse(value).success;

export function attachedRecipe(recipe: Recipe, viewerId: string | undefined): AttachedRecipe {
  const { id, updatedAt, hasCover, coverPosition, imageVersion, owner } = recipe;
  return { id, updatedAt, hasCover, coverPosition, imageVersion, ownerName: owner.id === viewerId ? null : ownerName(owner.id, owner.displayName), content: toRecipeInput(recipe) };
}

/** What "make it milder" is about: the last recipe that came up, with the changes so far */
export function currentRecipe(messages: ChatMessage[]): Pick<SuggestedRecipe, "content" | "of"> | undefined {
  for (const message of messages.toReversed()) {
    if (message.role === "user") {
      if (message.attached) return { content: message.attached.content, of: message.attached };
    } else if (message.recipe) {
      const { content, of, saved } = message.recipe;
      return saved ? { content: saved.content, of: saved } : { content, of };
    }
  }
  return undefined;
}

/** What was said before a recipe was attached is about something else, so it stays here */
export function chatRequest(messages: ChatMessage[]): AiChatInput {
  const start = messages.findLastIndex((message) => message.role === "user" && message.attached !== undefined);
  const talk = messages.slice(Math.max(start, 0));
  const answers = talk.filter((message) => message.role === "assistant");
  const recipe = currentRecipe(messages);
  return {
    messages: talk.slice(-aiChatMessages).map(({ role, text }) => ({ role, text })),
    recipe: recipe?.content,
    recipeId: recipe?.of?.id,
    shownRecipeIds: [...new Set(answers.flatMap(recipeIdsOf))].slice(-aiChatMemory),
    actions: answers.flatMap(({ actions = [] }) => actions.map(({ facts, isDone }) => ({ facts, isDone }))).slice(-aiChatMemory),
  };
}

const recipeIdsOf = ({ found, recipe }: AiMessage) => [...found.map(({ id }) => id), ...(recipe?.saved ? [recipe.saved.id] : [])];

/** `messages` are those the answer is for. The AI has no say in who sees a recipe or how it is rated */
export function toAiMessage({ text, found, recipe, actions }: AiChatAnswer, messages: ChatMessage[]): AiMessage {
  const message: AiMessage = { id: generateId(), role: "assistant", text, found, ...(actions.length > 0 ? { actions: actions.map((action) => ({ ...action, id: generateId(), isDone: false })) } : {}) };
  if (!recipe) return message;
  const of = recipe.isNew ? undefined : currentRecipe(messages)?.of;
  const content = of ? { ...recipe.content, visibility: of.content.visibility, rating: of.content.rating } : recipe.content;
  // Nothing to look at when the AI only repeats the recipe
  if (of && recipeChanges(of.content, content).length === 0) return message;
  return { ...message, recipe: { content, of } };
}

/** An older card about the same stored recipe, or about the meal plan, would take back what a later one changed */
export function isOutdated(messages: ChatMessage[], messageId: string): boolean {
  const index = messages.findIndex(({ id }) => id === messageId);
  const message = messages[index];
  if (message?.role !== "assistant") return false;
  if (message.plan) return messages.slice(index + 1).some((later) => later.role === "assistant" && later.plan !== undefined);
  const recipeId = message.recipe?.of?.id;
  return recipeId !== undefined && messages.slice(index + 1).some((later) => later.role === "assistant" && later.recipe?.of?.id === recipeId);
}
