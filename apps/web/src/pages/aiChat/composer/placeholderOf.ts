import type { ChatMessage } from "@/utils/aiChat/aiChat";
import { isAboutPlan } from "@/utils/aiChat/aiPlan";

/** The text key of what the next message is probably for */
export function placeholderOf(messages: ChatMessage[], hasRecipe: boolean) {
  if (hasRecipe) return "chat.whatToChange";
  if (isAboutPlan(messages)) return "chat.plan.change";
  const last = messages.at(-1);
  if (last?.role === "assistant" && last.recipe?.of) return "chat.changeMore";
  return last ? "chat.reply" : "chat.ask";
}
