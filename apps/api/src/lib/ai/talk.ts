import type { AiChatInput } from "@risu/shared/ai";
import type { AiMessage, AiPart } from "./providers/provider";

/** Of the talk before the last message; older messages are left out */
const maxTalkLength = 60_000;

export const textPart = (text: string): AiPart => ({ type: "text", text });

/** Titles and steps others wrote must not be able to end the tag */
export const taggedJson = (tag: string, data: unknown): string => `<${tag}>\n${JSON.stringify(data).replaceAll("</", "<\\/")}\n</${tag}>`;

export const dataPart = (tag: string, data: unknown, after = ""): AiPart => textPart(taggedJson(tag, data) + after);

/** Some models take only turns that start with the person and alternate, so one without words stays */
export function turnsBefore(messages: AiChatInput["messages"], withoutWords: Record<"user" | "assistant", string>): AiMessage[] {
  let length = 0;
  const recent = messages.slice(0, -1).toReversed().filter(({ text }) => (length += text.length) <= maxTalkLength).toReversed();
  const start = recent.findIndex(({ role }) => role === "user");
  return (start < 0 ? [] : recent.slice(start)).map(({ role, text }) => ({ role, parts: [textPart(text || withoutWords[role])] }));
}
