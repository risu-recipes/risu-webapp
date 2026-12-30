import type { AiPart, ProviderAdapter } from "./provider";
import { z } from "zod";
import { AiError } from "../aiError";
import { withSchema } from "../answerSchema";

const base = "https://generativelanguage.googleapis.com/v1beta";

const modelsSchema = z.object({ models: z.array(z.object({ name: z.string(), displayName: z.string().optional(), supportedGenerationMethods: z.array(z.string()).default([]) })).default([]) });
/** Gemini models that do not answer in text */
const otherModel = /tts|image|audio|live|embedding|robotics|computer-use/;

const answerSchema = z.object({
  status: z.string(),
  steps: z.array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() })),
});

// The revision pins the shape of the answer
const headersOf = (apiKey: string | null) => ({ "x-goog-api-key": apiKey ?? "", "api-revision": "2026-05-20" });

function contentOf(part: AiPart) {
  switch (part.type) {
    case "text":
      return { type: "text", text: part.text };
    case "image":
      return { type: "image", mime_type: part.mimeType, data: part.data };
    case "pdf":
      return { type: "document", mime_type: "application/pdf", data: part.data };
  }
}

/** Interactions API */
export const gemini: ProviderAdapter = {
  readsPdf: true,
  // Google says it may refuse large or deeply nested ones
  mayRefuseSchema: true,
  models: ({ apiKey }) => ({ url: `${base}/models?pageSize=1000`, headers: headersOf(apiKey) }),
  readModels: (answer) =>
    modelsSchema
      .parse(answer)
      .models
      .map((model) => ({ ...model, id: model.name.replace(/^models\//, "") }))
      .filter(({ id, supportedGenerationMethods }) => id.startsWith("gemini-") && !otherModel.test(id) && supportedGenerationMethods.includes("generateContent"))
      .map(({ id, displayName }) => ({ id, name: displayName ?? id })),
  ask: ({ apiKey }, model, { system, messages, schema, promptOnly }) => ({
    url: `${base}/interactions`,
    headers: headersOf(apiKey),
    body: {
      model,
      store: false,
      system_instruction: promptOnly ? withSchema(system, schema) : system,
      input: messages.map(({ role, parts }) => ({ type: role === "user" ? "user_input" : "model_output", content: parts.map(contentOf) })),
      ...(promptOnly ? {} : { response_format: { type: "text", mime_type: "application/json", schema } }),
    },
  }),
  readAnswer(answer) {
    const { status, steps } = answerSchema.parse(answer);
    const text = steps.flatMap((step) => (step.type === "model_output" ? (step.content ?? []) : [])).flatMap((content) => (content.type === "text" ? (content.text ?? "") : [])).join("");
    if (status !== "completed" || text === "") {
      throw new AiError("ai_failed");
    }
    return text;
  },
  // A wrong key is a 400 here
  refusalOf: (status, answer) => (status === 400 && JSON.stringify(answer ?? "").includes("API_KEY_INVALID") ? "ai_key_refused" : undefined),
};
