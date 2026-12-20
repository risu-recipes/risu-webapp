export type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

/** The JSON of every `<script type="application/ld+json">` block that parses; a broken block is skipped, not fatal */
export function jsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/type\s*=\s*["']?application\/ld\+json/i.test(match[1] ?? "")) {
      continue;
    }
    const body = (match[2] ?? "")
      .trim()
      .replace(/^<!--/, "")
      .replace(/-->$/, "")
      .replace(/^\/\/\s*<!\[CDATA\[|\/\/\s*\]\]>$/g, "")
      .replace(/^<!\[CDATA\[|\]\]>$/g, "")
      .trim();
    try {
      blocks.push(JSON.parse(body));
    } catch {
      // Sites with a stray comma or a raw line break in a string: the other blocks may still be fine
    }
  }
  return blocks;
}

/** The `@type` values of a node, with a schema.org prefix removed */
export function typesOf(node: JsonObject): string[] {
  const type = node["@type"];
  return (Array.isArray(type) ? type : [type]).filter((entry): entry is string => typeof entry === "string").map((entry) => entry.replace(/^https?:\/\/schema\.org\//, ""));
}

/** Every node of the blocks (graphs, arrays, `mainEntity` included), and the nodes that have an `@id` by that id so references can be followed */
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
    // A node that only points at another ("@id" alone) must not hide the node it points at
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

/** A `{ "@id": "..." }` reference replaced by the node it names, when there is one */
export function follow(value: unknown, byId: Map<string, JsonObject>): unknown {
  if (isObject(value) && typeof value["@id"] === "string" && Object.keys(value).length === 1) {
    return byId.get(value["@id"]) ?? value;
  }
  return value;
}

export { isObject };
