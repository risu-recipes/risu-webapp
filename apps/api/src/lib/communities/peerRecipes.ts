import type { PeerRecipeEntry } from "@risu/shared/peer";
import type { Db } from "../../db/connection";
import type { PeerTarget, PeerTransport } from "./transport";
import { maxPeerEntriesPerRequest, peerEntriesSchema, peerOverviewSchema, peerRecipeEntrySchema } from "@risu/shared/peer";
import { and, eq, inArray, sql } from "drizzle-orm";
import { peerRecipes, peers } from "../../db/schema";

/** Of a list entry as text. An entry of ours stays far below it: `maxIngredientChars` in ownRecipes.ts */
const maxEntryChars = 64 * 1024;
/** Of all entries of one server: no member can fill the disk of the others */
const maxCharsPerServer = 32 * 1024 * 1024;

/** The columns of a list entry; the ones beside `entry` are for filtering and sorting */
function columnsOf(peerKey: string, entry: PeerRecipeEntry) {
  return {
    peerKey,
    recipeId: entry.id,
    version: entry.version,
    title: entry.title,
    language: entry.language,
    totalTime: entry.prepTime + entry.cookingTime,
    stars: entry.stars.average ?? 0,
    ratingCount: entry.stars.count,
    categoryNames: entry.categories.map((name) => name.trim().toLowerCase()),
    copyOfPeerKey: entry.copyOf?.key ?? null,
    copyOfRecipeId: entry.copyOf?.recipeId ?? null,
    entry,
    createdAt: new Date(entry.createdAt),
  };
}

function chunksOf<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

/**
 * Reads what changed in the recipes of one server: its overview, then only the entries that are new or have another
 * version. Entries this server cannot read are left out, as are those beyond the limits. Throws a PeerError; what was read until then stays.
 */
export async function readPeerRecipes(db: Db, transport: PeerTransport, to: PeerTarget, now: Date): Promise<void> {
  const { key } = to;
  const overview = await transport.ask(to, { path: "/recipes" }, peerOverviewSchema);
  const known = new Map(db.select({ id: peerRecipes.recipeId, version: peerRecipes.version, chars: sql<number>`length(${peerRecipes.entry})` }).from(peerRecipes).where(eq(peerRecipes.peerKey, key)).all().map((row) => [row.id, row]));
  const listed = new Set(overview.recipes.map(({ id }) => id));
  const gone = [...known.keys()].filter((id) => !listed.has(id));
  db.transaction((tx) => {
    for (const ids of chunksOf(gone, maxPeerEntriesPerRequest)) {
      tx.delete(peerRecipes).where(and(eq(peerRecipes.peerKey, key), inArray(peerRecipes.recipeId, ids))).run();
    }
  });
  gone.forEach((id) => known.delete(id));
  let kept = [...known.values()].reduce((sum, { chars }) => sum + chars, 0);
  const wanted = overview.recipes.filter(({ id, version }) => known.get(id)?.version !== version).map(({ id }) => id);
  for (const ids of chunksOf(wanted, maxPeerEntriesPerRequest)) {
    const { entries } = await transport.ask(to, { method: "POST", path: "/recipes/entries", body: { ids } }, peerEntriesSchema);
    const readable = entries.flatMap((entry) => peerRecipeEntrySchema.safeParse(entry).data ?? []).filter((entry) => listed.has(entry.id));
    db.transaction((tx) => {
      // It may have left the community while it answered; its row went with it
      if (!tx.select({ key: peers.key }).from(peers).where(eq(peers.key, key)).get()) {
        return;
      }
      for (const entry of readable) {
        const columns = columnsOf(key, entry);
        const chars = JSON.stringify(entry).length;
        const grownBy = chars - (known.get(entry.id)?.chars ?? 0);
        if (chars > maxEntryChars || kept + grownBy > maxCharsPerServer) {
          continue;
        }
        kept += grownBy;
        tx.insert(peerRecipes).values(columns).onConflictDoUpdate({ target: [peerRecipes.peerKey, peerRecipes.recipeId], set: columns }).run();
      }
    });
  }
  db.update(peers).set({ name: overview.name, syncedAt: now, failingSince: null, needsUpdate: false }).where(eq(peers.key, key)).run();
}
