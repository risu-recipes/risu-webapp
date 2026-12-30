import { z } from "zod";
import { AiError } from "./aiError";

/** For every provider: only objects, lists, enums, null and plain values. No limits (some refuse them), nothing optional */
export function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  const { $schema, ...rest } = z.toJSONSchema(schema);
  return rest;
}

/** Servers without support for schemas may think aloud or wrap the JSON in a code block */
function jsonIn(text: string): string {
  const answer = text.slice(text.lastIndexOf("</think>") + 1);
  return answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1);
}

export function parseAnswer<T extends z.ZodType>(schema: T, text: string): z.output<T> {
  try {
    return schema.parse(JSON.parse(jsonIn(text)));
  } catch {
    throw new AiError("ai_failed");
  }
}
