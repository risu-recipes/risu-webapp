import type { AiMessage, AiPart, ProviderAdapter } from "./provider";
import { z } from "zod";
import { AiError } from "../aiError";
import { withSchema } from "../answerSchema";

const modelsSchema = z.object({ data: z.array(z.object({ id: z.string() })) });
const answerSchema = z.object({ choices: z.array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string().nullish() }) })).min(1) });

const headersOf = (apiKey: string | null): Record<string, string> => (apiKey ? { authorization: `Bearer ${apiKey}` } : {});

function contentOf(part: AiPart) {
  switch (part.type) {
    case "text":
      return { type: "text", text: part.text };
    case "image":
      return { type: "image_url", image_url: { url: `data:${part.mimeType};base64,${part.data}` } };
    case "pdf":
      // The format has no PDF; `readsPdf` keeps them away
      throw new AiError("ai_model_refused");
  }
}

/** Plain text as a string, as some servers take lists only for pictures */
function messageOf({ role, parts }: AiMessage) {
  const isText = parts.every((part) => part.type === "text");
  return { role, content: isText ? parts.map((part) => part.text).join("\n\n") : parts.map(contentOf) };
}

/** OpenAI's Chat Completions format, which Ollama, LM Studio, vLLM and many services speak */
export const custom: ProviderAdapter = {
  readsPdf: false,
  mayRefuseSchema: true,
  models: ({ apiKey, address }) => ({ url: `${address}/models`, headers: headersOf(apiKey) }),
  readModels: (answer) => modelsSchema.parse(answer).data.map(({ id }) => ({ id, name: id })),
  ask: ({ apiKey, address }, model, { system, messages, schema, promptOnly }) => ({
    url: `${address}/chat/completions`,
    headers: headersOf(apiKey),
    body: {
      model,
      stream: false,
      messages: [
        // In the text as well, as a server may ignore the format without a word
        { role: "system", content: withSchema(system, schema) },
        ...messages.map(messageOf),
      ],
      ...(promptOnly ? {} : { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema } } }),
    },
  }),
  readAnswer(answer) {
    const { finish_reason, message } = answerSchema.parse(answer).choices[0]!;
    if (finish_reason === "length" || !message.content) {
      throw new AiError("ai_failed");
    }
    return message.content;
  },
};
