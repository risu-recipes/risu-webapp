import type { ChatToolName, ChatTools } from "./chatTools";
import { z } from "zod";
import { CodedHttpException } from "../../http/errors";
import { isHiddenField } from "./chatTools";

/** Checks the arguments as the MCP server would; throws for those the chat does not have */
export function toolInput(tools: ChatTools, tool: ChatToolName, input: Record<string, unknown>): Record<string, unknown> {
  const hidden = Object.keys(input).find((field) => isHiddenField(tool, field));
  if (hidden) {
    throw new CodedHttpException(400, "validation_failed", `${tool} takes no ${hidden}`);
  }
  return tools.get(tool)!.input.parse(input);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Limits only make the prompt longer, as a wrong input comes back with what is wrong */
const noise = new Set(["$schema", "additionalProperties", "minLength", "maxLength", "pattern", "maxItems", "minItems", "exclusiveMinimum", "minimum", "maximum", "default", "description"]);

function withoutNoise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutNoise);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !noise.has(key)).map(([key, inner]) => [key, withoutNoise(inner)]));
}

/** The JSON schema of a tool's arguments, for the prompt */
export function inputSchemaOf(tools: ChatTools, tool: ChatToolName): unknown {
  const { properties = {}, ...schema } = z.toJSONSchema(tools.get(tool)!.input, { io: "input" });
  return withoutNoise({ ...schema, properties: Object.fromEntries(Object.entries(properties).filter(([field]) => !isHiddenField(tool, field))) });
}
