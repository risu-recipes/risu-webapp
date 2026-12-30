import type { AiConnection, AiQuestion } from "./provider";
import { describe, expect, it } from "bun:test";
import { adapters } from "./adapters";

const schema = { type: "object" };
const question: AiQuestion = {
  system: "Be brief.",
  schema,
  messages: [
    { role: "user", parts: [{ type: "image", mimeType: "image/jpeg", data: "aW1n" }, { type: "text", text: "Hi" }] },
    { role: "assistant", parts: [{ type: "text", text: "Hello" }] },
    { role: "user", parts: [{ type: "text", text: "More" }] },
  ],
};
const pdf: AiQuestion = { ...question, messages: [{ role: "user", parts: [{ type: "pdf", name: "recipe.pdf", data: "cGRm" }] }] };
const known = (provider: AiConnection["provider"]): AiConnection => ({ provider, apiKey: "k", address: null });

describe("OpenAI", () => {
  const { ask, readModels, readAnswer, refusalOf, models } = adapters.openai;

  it("asks the Responses API and has nothing stored", () => {
    const request = ask(known("openai"), "gpt-6", question);
    expect(request.url).toBe("https://api.openai.com/v1/responses");
    expect(request.headers).toEqual({ authorization: "Bearer k" });
    expect(request.body).toEqual({
      model: "gpt-6",
      store: false,
      instructions: "Be brief.",
      input: [
        { role: "user", content: [{ type: "input_image", image_url: "data:image/jpeg;base64,aW1n" }, { type: "input_text", text: "Hi" }] },
        { role: "assistant", content: [{ type: "output_text", text: "Hello" }] },
        { role: "user", content: [{ type: "input_text", text: "More" }] },
      ],
      text: { format: { type: "json_schema", name: "answer", strict: true, schema } },
    });
    expect(ask(known("openai"), "gpt-6", pdf).body).toMatchObject({ input: [{ content: [{ type: "input_file", filename: "recipe.pdf", file_data: "data:application/pdf;base64,cGRm" }] }] });
    expect(models(known("openai")).body).toBeUndefined();
  });

  it("lists only models to talk to, newest first", () => {
    const ids = ["gpt-5", "gpt-6.2-sol", "gpt-6-audio", "gpt-image-3", "text-embedding-4", "whisper-1", "o5"];
    expect(readModels({ data: ids.map((id, created) => ({ id, created })) }).map(({ id }) => id)).toEqual(["o5", "gpt-6.2-sol", "gpt-5"]);
  });

  it("reads the text past the reasoning and refuses a cut or declined answer", () => {
    const message = { type: "message", content: [{ type: "output_text", text: "{}" }] };
    expect(readAnswer({ status: "completed", output: [{ type: "reasoning" }, message] })).toBe("{}");
    expect(() => readAnswer({ status: "incomplete", output: [message] })).toThrow();
    expect(() => readAnswer({ status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "No" }] }] })).toThrow();
  });

  it("tells an empty account from too many requests", () => {
    expect(refusalOf!(429, { error: { type: "insufficient_quota" } })).toBe("ai_out_of_credit");
    expect(refusalOf!(429, { error: { code: "credit_balance_exhausted" } })).toBe("ai_out_of_credit");
    expect(refusalOf!(429, { error: { code: "rate_limit_exceeded" } })).toBeUndefined();
    expect(refusalOf!(500, undefined)).toBeUndefined();
  });
});

describe("Anthropic", () => {
  const { ask, readModels, readAnswer, refusalOf } = adapters.anthropic;

  it("asks the Messages API", () => {
    const request = ask(known("anthropic"), "claude-x", question);
    expect(request.url).toBe("https://api.anthropic.com/v1/messages");
    expect(request.headers).toEqual({ "x-api-key": "k", "anthropic-version": "2023-06-01" });
    expect(request.body).toMatchObject({
      system: "Be brief.",
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "aW1n" } }, { type: "text", text: "Hi" }] }, { role: "assistant" }, { role: "user" }],
      output_config: { format: { type: "json_schema", schema } },
    });
    expect(ask(known("anthropic"), "claude-x", pdf).body).toMatchObject({ messages: [{ content: [{ type: "document", source: { media_type: "application/pdf", data: "cGRm" } }] }] });
  });

  it("reads models, answers and refusals", () => {
    expect(readModels({ data: [{ id: "claude-x", display_name: "Claude X" }] })).toEqual([{ id: "claude-x", name: "Claude X" }]);
    const content = [{ type: "thinking" }, { type: "text", text: "{}" }];
    expect(readAnswer({ stop_reason: "end_turn", content })).toBe("{}");
    expect(() => readAnswer({ stop_reason: "max_tokens", content })).toThrow();
    expect(() => readAnswer({ stop_reason: "refusal", content })).toThrow();
    expect(refusalOf!(402, null)).toBe("ai_out_of_credit");
    expect(refusalOf!(429, { error: { details: { error_code: "enforced_spend_limit_reached" } } })).toBe("ai_out_of_credit");
    expect(refusalOf!(429, { error: { type: "rate_limit_error" } })).toBeUndefined();
  });
});

describe("Gemini", () => {
  const { ask, readModels, readAnswer, refusalOf } = adapters.gemini;

  it("asks the Interactions API and has nothing stored", () => {
    const request = ask(known("gemini"), "gemini-4", question);
    expect(request.url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(request.headers["x-goog-api-key"]).toBe("k");
    expect(request.body).toEqual({
      model: "gemini-4",
      store: false,
      system_instruction: "Be brief.",
      input: [
        { type: "user_input", content: [{ type: "image", mime_type: "image/jpeg", data: "aW1n" }, { type: "text", text: "Hi" }] },
        { type: "model_output", content: [{ type: "text", text: "Hello" }] },
        { type: "user_input", content: [{ type: "text", text: "More" }] },
      ],
      response_format: { type: "text", mime_type: "application/json", schema },
    });
    expect(ask(known("gemini"), "gemini-4", pdf).body).toMatchObject({ input: [{ content: [{ type: "document", mime_type: "application/pdf", data: "cGRm" }] }] });
  });

  it("can leave out the format, with the schema in the text", () => {
    const body = ask(known("gemini"), "gemini-4", { ...question, promptOnly: true }).body as Record<string, unknown>;
    expect(body).not.toHaveProperty("response_format");
    expect(body.system_instruction).toContain(JSON.stringify(schema));
  });

  it("reads models, answers and a refused key", () => {
    const supportedGenerationMethods = ["generateContent"];
    expect(
      readModels({ models: [{ name: "models/gemini-4", displayName: "Gemini 4", supportedGenerationMethods }, { name: "models/gemini-4-tts", supportedGenerationMethods }, { name: "models/gemini-embedding-2" }, { name: "models/veo-4", supportedGenerationMethods }] })
    ).toEqual([{ id: "gemini-4", name: "Gemini 4" }]);
    const steps = [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: "{}" }] }];
    expect(readAnswer({ status: "completed", steps })).toBe("{}");
    expect(() => readAnswer({ status: "incomplete", steps })).toThrow();
    expect(refusalOf!(400, { error: { details: [{ reason: "API_KEY_INVALID" }] } })).toBe("ai_key_refused");
    expect(refusalOf!(400, { error: { message: "Bad schema" } })).toBeUndefined();
  });
});

describe("own address", () => {
  const { ask, models, readAnswer } = adapters.custom;
  const connection: AiConnection = { provider: "custom", apiKey: null, address: "http://ollama.lan:11434/v1" };

  it("asks below the address, without a key when there is none", () => {
    const request = ask(connection, "llama", question);
    expect(request.url).toBe("http://ollama.lan:11434/v1/chat/completions");
    expect(request.headers).toEqual({});
    expect(models({ ...connection, apiKey: "k" })).toEqual({ url: "http://ollama.lan:11434/v1/models", headers: { authorization: "Bearer k" } });
    const { messages, response_format } = request.body as { messages: { content: unknown }[]; response_format: unknown };
    expect(messages[0]!.content).toContain(JSON.stringify(schema));
    expect(messages[1]!.content).toEqual([{ type: "image_url", image_url: { url: "data:image/jpeg;base64,aW1n" } }, { type: "text", text: "Hi" }]);
    expect(messages[2]!.content).toBe("Hello");
    expect(response_format).toMatchObject({ type: "json_schema" });
    expect(ask(connection, "llama", { ...question, promptOnly: true }).body).not.toHaveProperty("response_format");
  });

  it("reads the answer and refuses a cut or empty one", () => {
    expect(readAnswer({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] })).toBe("{}");
    expect(() => readAnswer({ choices: [{ finish_reason: "length", message: { content: "{" } }] })).toThrow();
    expect(() => readAnswer({ choices: [{ message: { content: "" } }] })).toThrow();
  });
});
