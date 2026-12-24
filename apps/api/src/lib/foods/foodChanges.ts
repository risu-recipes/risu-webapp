import type { DbCtx, NotifyCtx } from "../../context";
import type { Db } from "../../db/connection";
import { runLogged } from "../jobs/every";
import { invalidateCatalog } from "./catalog";
import { refreshRecipeFoods } from "./recipeFoods";

/**
 * When recipes are matched again after an admin's change: once no change came for `quietMs`, so a burst (an AI adding
 * spellings one call at a time) is matched once, but at the latest `maxWaitMs` after the first change of a burst.
 * Tests shorten them.
 */
export const recipeFoodsRefreshTiming = { quietMs: 5000, maxWaitMs: 60_000 };

/** How long to wait from `now` before matching again, for a burst that started at `firstChangeAt` */
export function refreshDelay(firstChangeAt: number, now: number, timing = recipeFoodsRefreshTiming): number {
  return Math.max(0, Math.min(timing.quietMs, firstChangeAt + timing.maxWaitMs - now));
}

const pending = new WeakMap<Db, { timer: ReturnType<typeof setTimeout>; firstChangeAt: number }>();

/**
 * After an admin changed the food list: the next read builds the catalog again, and recipes are matched against it a
 * little later (see `recipeFoodsRefreshTiming`). Whatever reads `recipe_foods` calls `refreshRecipeFoods` first, so it
 * never sees rows of the old list.
 */
export function foodListChanged(ctx: NotifyCtx): void {
  invalidateCatalog(ctx);
  const before = pending.get(ctx.db);
  if (before) clearTimeout(before.timer);
  const firstChangeAt = before?.firstChangeAt ?? Date.now();
  const timer = setTimeout(() => {
    pending.delete(ctx.db);
    void runLogged(ctx.log, { name: "Matching recipes to the changed foods", area: "admin", run: () => refreshRecipeFoods(ctx) });
  }, refreshDelay(firstChangeAt, Date.now()));
  timer.unref();
  pending.set(ctx.db, { timer, firstChangeAt });
}

/** Drops a pending match, before the database closes (shutdown, the end of a test); the next start matches anyway */
export function cancelFoodRefresh(ctx: DbCtx): void {
  const before = pending.get(ctx.db);
  if (before) clearTimeout(before.timer);
  pending.delete(ctx.db);
}
