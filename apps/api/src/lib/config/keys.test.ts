import type { KeyKind } from "./keys";
import { describe, expect, it } from "bun:test";
import { z } from "zod";
import { configKeys } from "./keys";
import { configSchema } from "./schema";

interface JsonNode {
  type?: string;
  properties?: Record<string, JsonNode>;
  items?: JsonNode;
  anyOf?: JsonNode[];
}

/** The settable leaves of the schema with the kind an environment variable has to be read as */
function schemaLeaves(node: JsonNode, path: string[] = []): Array<[string, KeyKind]> {
  if (node.type === "object" && node.properties) {
    return Object.entries(node.properties).flatMap(([key, child]) => schemaLeaves(child, [...path, key]));
  }
  // OIDC providers are a list of objects, set with their own numbered variables (RISU_AUTH_OIDC_0_ID, ...)
  if (node.type === "array" && node.items?.type === "object") {
    return [];
  }
  const type = node.type ?? node.anyOf?.[0]?.type;
  const kind: KeyKind = type === "integer" || type === "number" ? "number" : type === "boolean" ? "boolean" : type === "array" ? "list" : "string";
  return [[path.join("."), kind]];
}

describe("configKeys", () => {
  it("lists every key of the schema with its kind, so each one can be set by an environment variable", () => {
    const schema = z.toJSONSchema(configSchema, { io: "input", unrepresentable: "any" }) as JsonNode;
    const declared = configKeys.map((key): [string, KeyKind] => [key.path, key.kind]);
    expect(declared.toSorted()).toEqual(schemaLeaves(schema).toSorted());
  });
});
