import type { createApp } from "../app";
import type { TestUser } from "./authHelpers";
import { testOrigin } from "./authHelpers";

export const says = (text: string) => ({ role: "user", text });

/** An answer of the AI in a chat, without anything in it */
export const chatAnswer = { text: "Hello!", search: null, calls: [] as { tool: string; input: string }[], found: [] as string[], isNewRecipe: false, recipe: null };

export function sendChat(app: ReturnType<typeof createApp>, as: Pick<TestUser, "cookie"> | undefined, chat: unknown, files: File[] = []) {
  const form = new FormData();
  form.set("chat", typeof chat === "string" ? chat : JSON.stringify(chat));
  files.forEach((file) => form.append("files", file));
  return app.request("/api/v1/ai/chat", { method: "POST", body: form, headers: { origin: testOrigin, ...(as ? { cookie: as.cookie } : {}) } }, {});
}
