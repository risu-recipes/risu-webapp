import type { DbConfigCtx } from "../../context";
import type { Reader } from "../../db/connection";
import { dateInZone } from "@risu/shared/calendarDate";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { aiUsage } from "../../db/schema";
import { AiError } from "./aiError";

/** YYYY-MM in the server's time zone */
export const usageMonth = ({ config }: Pick<DbConfigCtx, "config">, now = new Date()): string => dateInZone(now, config.server.timezone).slice(0, 7);

const rowOf = (userId: string, month: string) => and(eq(aiUsage.userId, userId), eq(aiUsage.month, month));

const requestsIn = (db: Reader, userId: string, month: string): number =>
  db.select({ requests: aiUsage.requests }).from(aiUsage).where(rowOf(userId, month)).get()?.requests ?? 0;

export const usedRequests = (ctx: DbConfigCtx, userId: string): number => requestsIn(ctx.db, userId, usageMonth(ctx));

/** Counted before asking, so requests at the same time cannot pass the limit. Returns what takes it back */
export function countRequest(ctx: DbConfigCtx, userId: string, monthlyLimit: number): () => void {
  const { db } = ctx;
  const month = usageMonth(ctx);
  db.transaction((tx) => {
    if (requestsIn(tx, userId, month) >= monthlyLimit) {
      throw new AiError("ai_limit_reached");
    }
    tx.delete(aiUsage).where(lt(aiUsage.month, month)).run();
    tx.insert(aiUsage)
      .values({ userId, month, requests: 1 })
      .onConflictDoUpdate({ target: [aiUsage.userId, aiUsage.month], set: { requests: sql`${aiUsage.requests} + 1` } })
      .run();
  });
  return () => {
    db.update(aiUsage).set({ requests: sql`${aiUsage.requests} - 1` }).where(and(rowOf(userId, month), gt(aiUsage.requests, 0))).run();
  };
}
