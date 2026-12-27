import type { JsonObject } from "../../json";
import { isObject } from "../../json";
import { scriptsOf } from "./html";

/** Broken blocks are skipped */
export function jsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  for (const script of scriptsOf(html)) {
    if (!/type\s*=\s*["']?application\/ld\+json/i.test(script.attributes)) {
      continue;
    }
    const body = script.body
      .trim()
      .replace(/^<!--/, "")
      .replace(/-->$/, "")
      .replace(/^\/\/\s*<!\[CDATA\[|\/\/\s*\]\]>$/g, "")
      .replace(/^<!\[CDATA\[|\]\]>$/g, "")
      .trim();
    try {
      blocks.push(JSON.parse(body));
    } catch {
      // Invalid JSON (stray comma, raw newline): skip this block only
    }
  }
  return blocks;
}

/** The `@type` values of a node, with a schema.org prefix removed */
export function typesOf(node: JsonObject): string[] {
  const type = node["@type"];
  return (Array.isArray(type) ? type : [type]).filter((entry): entry is string => typeof entry === "string").map((entry) => entry.replace(/^https?:\/\/schema\.org\//, ""));
}

/** Includes graphs and `mainEntity`; `byId` for references */
export function collectNodes(blocks: unknown[]): { nodes: JsonObject[]; byId: Map<string, JsonObject> } {
  const nodes: JsonObject[] = [];
  const byId = new Map<string, JsonObject>();
  const visit = (value: unknown, depth: number): void => {
    if (depth > 12) {
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((entry) => visit(entry, depth + 1));
      return;
    }
    if (!isObject(value)) {
      return;
    }
    nodes.push(value);
    const id = value["@id"];
    // A bare "@id" reference must not hide its target
    if (typeof id === "string" && Object.keys(value).length > 1 && !byId.has(id)) {
      byId.set(id, value);
    }
    visit(value["@graph"], depth + 1);
    visit(value.mainEntity, depth + 1);
    visit(value.isPartOf, depth + 1);
    visit(value.publisher, depth + 1);
  };
  visit(blocks, 0);
  return { nodes, byId };
}

export function follow(value: unknown, byId: Map<string, JsonObject>): unknown {
  if (isObject(value) && typeof value["@id"] === "string" && Object.keys(value).length === 1) {
    return byId.get(value["@id"]) ?? value;
  }
  return value;
}
