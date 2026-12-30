import type { AiSuggestedAction } from "@risu/shared/aiActions";
import { aiSuggestedActionSchema } from "@risu/shared/aiActions";

/** A change the AI suggested; it happens when the person taps its button */
export interface SuggestedAction extends AiSuggestedAction {
  /** Within the chat */
  id: string;
  isDone: boolean;
}

export function isSuggestedAction(value: unknown): value is SuggestedAction {
  const { id, isDone, ...action } = (value ?? {}) as Partial<SuggestedAction>;
  return typeof id === "string" && typeof isDone === "boolean" && aiSuggestedActionSchema.safeParse(action).success;
}
