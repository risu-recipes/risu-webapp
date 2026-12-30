import type { NotifyCtx } from "../../context";
import type { RecipeSourceRow } from "../../db/schema";
import type { FoundRecipes } from "./foundRecipe";
import type { SourceFetch, SourceFetchDeps } from "./sourceFetch";
import { dayMs } from "@risu/shared/calendarDate";
import { eq } from "drizzle-orm";
import { peers, recipeSources } from "../../db/schema";
import { every, runLogged } from "../jobs/every";
import { readAddress } from "./addressSource";
import { SourceError } from "./sourceError";
import { createSourceFetch } from "./sourceFetch";
import { apiKeyOf, findSource } from "./sources";
import { storeRecipes } from "./storeRecipes";
import { readTheMealDb } from "./theMealDb/theMealDb";

const hourMs = 60 * 60 * 1000;
const checkEveryMs = hourMs;
const retryAfterMs = 6 * hourMs;
/** For all pages of a source. Adding one waits for it, so it stays below the `idleTimeout` in index.ts */
const defaultReadMs = 100 * 1000;

export interface SourceServiceDeps extends SourceFetchDeps {
  now?: () => Date;
  /** For tests */
  maxReadMs?: number;
}

/** Reads the recipes of all sources once a day */
export function createSourceService(ctx: NotifyCtx, deps: SourceServiceDeps = {}) {
  const now = deps.now ?? (() => new Date());
  const { db, log } = ctx;
  const fetch = createSourceFetch(ctx, deps);
  /** One at a time per source; a second request waits, as key or address may have changed */
  const updating = new Map<string, Promise<void>>();
  let stopChecks: (() => void) | undefined;
  let stopped = false;

  /** Throws SourceError. A source without recipes counts as unreadable, so a mistake there empties nothing here */
  async function read({ kind, address }: Pick<RecipeSourceRow, "kind" | "address">, apiKey: string): Promise<FoundRecipes> {
    const until = AbortSignal.timeout(deps.maxReadMs ?? defaultReadMs);
    const reader: Pick<SourceFetch, "json"> = { json: (url, key) => fetch.json(url, key, until) };
    const found = await (kind === "themealdb" ? readTheMealDb(reader, apiKey) : readAddress(reader, address!, apiKey));
    if (found.recipes.length === 0) throw new SourceError("source_unreadable");
    return found;
  }

  async function store(key: string, { name, recipes }: FoundRecipes): Promise<void> {
    await storeRecipes(db, key, recipes);
    const at = now();
    db.update(peers).set({ name, syncedAt: at }).where(eq(peers.key, key)).run();
    db.update(recipeSources).set({ triedAt: at, problem: null }).where(eq(recipeSources.key, key)).run();
  }

  async function update(key: string): Promise<void> {
    const source = findSource(ctx, key);
    if (!source || stopped) return;
    try {
      const found = await read(source, apiKeyOf(ctx, source));
      if (!stopped) await store(key, found);
    } catch (error) {
      // Our own stop says nothing about the source
      if (stopped) return;
      if (!(error instanceof SourceError)) throw error;
      log.warn("sources", "Could not update the recipes of a source", { source: key, reason: error.problem });
      db.update(recipeSources).set({ triedAt: now(), problem: error.problem }).where(eq(recipeSources.key, key)).run();
    }
  }

  function updateSoon(key: string): Promise<void> {
    const run = (updating.get(key) ?? Promise.resolve())
      .then(() => runLogged(log, { name: "Updating a recipe source", area: "sources", run: () => update(key) }))
      .finally(() => {
        if (updating.get(key) === run) updating.delete(key);
      });
    updating.set(key, run);
    return run;
  }

  function isDue({ triedAt, problem }: RecipeSourceRow): boolean {
    return !triedAt || now().getTime() - triedAt.getTime() >= (problem ? retryAfterMs : dayMs);
  }

  async function checkAll(): Promise<void> {
    const shown = db.select().from(recipeSources).where(eq(recipeSources.isShown, true)).all();
    for (const { key } of shown.filter(isDue)) await updateSoon(key);
  }

  return {
    read,
    store,
    updateSoon,
    checkAll,
    isDue,
    picture: fetch.picture,
    isUpdating: (key: string): boolean => updating.has(key),

    start(): void {
      stopChecks = every(log, { name: "Checking the recipe sources", area: "sources", intervalMs: checkEveryMs, run: checkAll });
    },

    /** Aborts requests so nothing writes after the database closes */
    async stop(): Promise<void> {
      stopped = true;
      stopChecks?.();
      fetch.close();
      await Promise.all(updating.values());
    },
  };
}

export type SourceService = ReturnType<typeof createSourceService>;
