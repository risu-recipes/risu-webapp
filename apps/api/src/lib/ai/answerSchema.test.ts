import { describe, expect, it } from "bun:test";
import { z } from "zod";
import { jsonSchemaOf, parseAnswer } from "./answerSchema";
import { chatAnswerSchema } from "./chat/chatPrompt";
import { importAnswerSchema } from "./import/importPrompt";

/** What OpenAI, Anthropic and Gemini all take in a strict schema */
const allowed = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "anyOf"]);

function check(schema: Record<string, unknown>): void {
  expect(Object.keys(schema).filter((key) => !allowed.has(key))).toEqual([]);
  const { properties, items, anyOf } = schema as { properties?: Record<string, Record<string, unknown>>; items?: Record<string, unknown>; anyOf?: Record<string, unknown>[] };
  if (properties) {
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(Object.keys(properties));
  }
  [...Object.values(properties ?? {}), ...(items ? [items] : []), ...(anyOf ?? [])].forEach(check);
}

describe("jsonSchemaOf", () => {
  it.each([["import", importAnswerSchema], ["chat", chatAnswerSchema]] as const)("keeps the %s answer within what every provider takes", (_name, schema) => {
    check(jsonSchemaOf(schema));
  });
});

describe("parseAnswer", () => {
  const schema = z.object({ a: z.number() });

  it.each(["{\"a\":1}", "```json\n{\"a\":1}\n```", "<think>Maybe {\"a\":2}?</think>\nHere: {\"a\":1}"])("reads %s", (text) => {
    expect(parseAnswer(schema, text)).toEqual({ a: 1 });
  });

  it.each(["", "I cannot do that", "{\"a\":\"x\"}", "{\"a\":1"])("refuses %s", (text) => {
    expect(() => parseAnswer(schema, text)).toThrow("The AI gave no usable answer");
  });
});
