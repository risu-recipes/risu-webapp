import type { DbCtx, NotifyCtx } from "../../context";
import type { Db } from "../../db/connection";
import { runLogged } from "../jobs/every";
import { invalidateCatalog } from "./catalog";
import { refreshRecipeFoods } from "./recipeFoods";

/** Rematch after `quietMs` without changes, so a burst matches once, at latest `maxWaitMs` after the first */
export const recipeFoodsRefreshTiming = { quietMs: 5000, maxWaitMs: 60_000 };

export function refreshDelay(firstChangeAt: number, now: number, timing = recipeFoodsRefreshTiming): number {
  return Math.max(0, Math.min(timing.quietMs, firstChangeAt + timing.maxWaitMs - now));
}

const pending = new WeakMap<Db, { timer: ReturnType<typeof setTimeout>; firstChangeAt: number }>();

/** Rematches later; readers of `recipe_foods` call `refreshRecipeFoods` first, so never see old rows */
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
