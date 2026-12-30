import type { AiChatAnswer, AiChatInput } from "@risu/shared/ai";
import type { Recipe, RecipeMeta, RecipeSummary } from "@risu/shared/recipe";
import type { RecipeDraft } from "@/models/recipe";
import { aiChatMessages } from "@risu/shared/ai";
import { generateId } from "../idUtils";
import { ownerName } from "../ownerName";
import { toRecipeInput } from "../recipeUtils/recipeInput";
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
}

export type ChatMessage = UserMessage | AiMessage;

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
  return {
    messages: messages.slice(Math.max(start, 0)).slice(-aiChatMessages).map(({ role, text }) => ({ role, text })),
    recipe: currentRecipe(messages)?.content,
  };
}

/** `messages` are those the answer is for */
export function toAiMessage({ text, found, recipe }: AiChatAnswer, messages: ChatMessage[]): AiMessage {
  const message: AiMessage = { id: generateId(), role: "assistant", text, found };
  if (!recipe) return message;
  const of = recipe.isNew ? undefined : currentRecipe(messages)?.of;
  // Nothing to look at when the AI only repeats the recipe
  if (of && recipeChanges(of.content, recipe.content).length === 0) return message;
  return { ...message, recipe: { content: recipe.content, of } };
}

/** An older card about the same stored recipe would take back what a later one changed */
export function isOutdated(messages: ChatMessage[], messageId: string): boolean {
  const index = messages.findIndex(({ id }) => id === messageId);
  const message = messages[index];
  const recipeId = message?.role === "assistant" ? message.recipe?.of?.id : undefined;
  return recipeId !== undefined && messages.slice(index + 1).some((later) => later.role === "assistant" && later.recipe?.of?.id === recipeId);
}
