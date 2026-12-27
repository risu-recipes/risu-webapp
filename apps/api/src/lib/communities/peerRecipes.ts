import type { PeerRecipeEntry } from "@risu/shared/peer";
import type { Db } from "../../db/connection";
import type { PeerTarget, PeerTransport } from "./transport";
import { maxPeerEntriesPerRequest, peerEntriesSchema, peerOverviewSchema, peerRecipeEntrySchema } from "@risu/shared/peer";
import { and, eq, inArray, sql } from "drizzle-orm";
import { peerRecipes, peers } from "../../db/schema";

/** Size of one list entry as text; our own stay far below it (`maxIngredientChars`) */
const maxEntryChars = 64 * 1024;
/** Per server, so no member can fill others' disks */
const maxCharsPerServer = 32 * 1024 * 1024;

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

/** Fetches only new or changed entries, skipping unreadable or over-limit ones. Throws PeerError; progress stays */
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
      // It may have left while answering; its row went with it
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
