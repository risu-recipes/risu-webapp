import type { PeerRecipeEntry } from "@risu/shared/peer";
import type { PeerTransport } from "./transport";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { peerRecipes, peers } from "../../db/schema";
import { createTestContext } from "../../test/createTestContext";
import { readPeerRecipes } from "./peerRecipes";

let test: ReturnType<typeof createTestContext>;
const to = { key: "k".repeat(43), origin: "https://mia.example.org", communityId: "c1" };

beforeEach(() => {
  test = createTestContext();
  test.ctx.db.insert(peers).values({ key: to.key }).run();
});

afterEach(() => test.cleanup());

const entry = (id: string, version: string): PeerRecipeEntry => ({
  id,
  version,
  title: "Pho",
  description: "",
  language: "en",
  difficulty: 1,
  prepTime: 0,
  cookingTime: 0,
  ownerName: "Mia",
  categories: [],
  ingredients: Array.from({ length: 500 }, () => "x".repeat(100)),
  stars: { average: null, count: 0 },
  hasCover: false,
  coverPosition: { x: 50, y: 50 },
  imageVersion: 0,
  createdAt: "2026-12-25T10:00:00.000Z",
  copyOf: null,
});

/** A server with these entries */
function serverWith(entries: PeerRecipeEntry[]): PeerTransport {
  const ask = async (_to: unknown, { path, body }: { path: string; body?: unknown }) => {
    const ids = (body as { ids: string[] } | undefined)?.ids ?? [];
    return path === "/recipes" ? { name: "Mia", recipes: entries.map(({ id, version }) => ({ id, version })) } : { entries: entries.filter(({ id }) => ids.includes(id)) };
  };
  return { ask } as unknown as PeerTransport;
}

describe("the recipes read from another server", () => {
  it("may all change at once: the limit counts an entry that is replaced only once", async () => {
    // More than half of what one server may fill
    const ids = Array.from({ length: 400 }, (_, index) => `r${index}`);
    await readPeerRecipes(test.ctx.db, serverWith(ids.map((id) => entry(id, "1"))), to, new Date());
    await readPeerRecipes(test.ctx.db, serverWith(ids.map((id) => entry(id, "2"))), to, new Date());
    const changed = test.ctx.db.select({ version: peerRecipes.version }).from(peerRecipes).all().filter(({ version }) => version === "2");
    expect(changed).toHaveLength(ids.length);
  });

  it("stop at the limit for one server", async () => {
    const ids = Array.from({ length: 800 }, (_, index) => `r${index}`);
    await readPeerRecipes(test.ctx.db, serverWith(ids.map((id) => entry(id, "1"))), to, new Date());
    const { length } = test.ctx.db.select({ id: peerRecipes.id }).from(peerRecipes).all();
    expect(length).toBeGreaterThan(600);
    expect(length).toBeLessThan(700);
  });
});
