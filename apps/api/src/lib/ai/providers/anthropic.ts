import type { AiPart, ProviderAdapter } from "./provider";
import { z } from "zod";
import { AiError } from "../aiError";

const base = "https://api.anthropic.com/v1";
/** Required; room for a long recipe and for thinking before it */
const maxAnswerTokens = 16_000;

const modelsSchema = z.object({ data: z.array(z.object({ id: z.string(), display_name: z.string().optional() })) });
const answerSchema = z.object({ stop_reason: z.string().nullish(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })) });
const errorSchema = z.object({ error: z.object({ details: z.object({ error_code: z.string().nullish() }).nullish() }) });

const headersOf = (apiKey: string | null) => ({ "x-api-key": apiKey ?? "", "anthropic-version": "2023-06-01" });

function blockOf(part: AiPart) {
  switch (part.type) {
    case "text":
      return { type: "text", text: part.text };
    case "image":
      return { type: "image", source: { type: "base64", media_type: part.mimeType, data: part.data } };
    case "pdf":
      return { type: "document", title: part.name, source: { type: "base64", media_type: "application/pdf", data: part.data } };
  }
}

/** Messages API */
export const anthropic: ProviderAdapter = {
  readsPdf: true,
  models: ({ apiKey }) => ({ url: `${base}/models?limit=1000`, headers: headersOf(apiKey) }),
  readModels: (answer) => modelsSchema.parse(answer).data.map(({ id, display_name }) => ({ id, name: display_name ?? id })),
  ask: ({ apiKey }, model, { system, messages, schema }) => ({
    url: `${base}/messages`,
    headers: headersOf(apiKey),
    body: {
      model,
      max_tokens: maxAnswerTokens,
      system,
      messages: messages.map(({ role, parts }) => ({ role, content: parts.map(blockOf) })),
      output_config: { format: { type: "json_schema", schema } },
    },
  }),
  readAnswer(answer) {
    const { stop_reason, content } = answerSchema.parse(answer);
    const text = content.flatMap((block) => (block.type === "text" ? (block.text ?? "") : [])).join("");
    // Others are "refusal" and "max_tokens"
    if (stop_reason !== "end_turn" || text === "") {
      throw new AiError("ai_failed");
    }
    return text;
  },
  refusalOf(status, answer) {
    const details = errorSchema.safeParse(answer).data?.error.details;
    return status === 402 || details?.error_code === "enforced_spend_limit_reached" ? "ai_out_of_credit" : undefined;
  },
};
