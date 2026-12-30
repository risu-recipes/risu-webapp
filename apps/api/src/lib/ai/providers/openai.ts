import type { AiPart, ProviderAdapter } from "./provider";
import { z } from "zod";
import { AiError } from "../aiError";

const base = "https://api.openai.com/v1";

const modelsSchema = z.object({ data: z.array(z.object({ id: z.string(), created: z.number().default(0) })) });
const chatModel = /^(?:gpt-|chatgpt-|o\d|ft:gpt-)/;
/** The list says nothing about what a model can do */
const otherModel = /audio|realtime|transcribe|tts|image|search|instruct|live|embedding|moderation/;

const answerSchema = z.object({
  status: z.string(),
  output: z.array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() })),
});

const errorSchema = z.object({ error: z.object({ code: z.string().nullish(), type: z.string().nullish() }) });
const outOfCredit = /insufficient_quota|credit_balance_exhausted|spend_limit_exceeded|usage_limit_exceeded|billing/;

const headersOf = (apiKey: string | null) => ({ authorization: `Bearer ${apiKey ?? ""}` });

function contentOf(role: "user" | "assistant", part: AiPart) {
  switch (part.type) {
    case "text":
      return { type: role === "user" ? "input_text" : "output_text", text: part.text };
    case "image":
      return { type: "input_image", image_url: `data:${part.mimeType};base64,${part.data}` };
    case "pdf":
      return { type: "input_file", filename: part.name, file_data: `data:application/pdf;base64,${part.data}` };
  }
}

/** Responses API */
export const openAi: ProviderAdapter = {
  readsPdf: true,
  models: ({ apiKey }) => ({ url: `${base}/models`, headers: headersOf(apiKey) }),
  readModels: (answer) =>
    modelsSchema
      .parse(answer)
      .data
      .filter(({ id }) => chatModel.test(id) && !otherModel.test(id))
      .sort((a, b) => b.created - a.created)
      .map(({ id }) => ({ id, name: id })),
  ask: ({ apiKey }, model, { system, messages, schema }) => ({
    url: `${base}/responses`,
    headers: headersOf(apiKey),
    body: {
      model,
      // Kept for 30 days otherwise
      store: false,
      instructions: system,
      input: messages.map(({ role, parts }) => ({ role, content: parts.map((part) => contentOf(role, part)) })),
      text: { format: { type: "json_schema", name: "answer", strict: true, schema } },
    },
  }),
  readAnswer(answer) {
    const { status, output } = answerSchema.parse(answer);
    const text = output.flatMap((item) => (item.type === "message" ? (item.content ?? []) : [])).flatMap((content) => (content.type === "output_text" ? (content.text ?? "") : [])).join("");
    if (status !== "completed" || text === "") {
      throw new AiError("ai_failed");
    }
    return text;
  },
  refusalOf(_status, answer) {
    const { error } = errorSchema.safeParse(answer).data ?? {};
    return outOfCredit.test(`${error?.code} ${error?.type}`) ? "ai_out_of_credit" : undefined;
  },
};
