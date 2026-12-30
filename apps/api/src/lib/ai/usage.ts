import type { DbCtx } from "../../context";
import type { Reader } from "../../db/connection";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { aiUsage } from "../../db/schema";
import { AiError } from "./aiError";

/** YYYY-MM in the server's time zone */
export function usageMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const rowOf = (userId: string, month: string) => and(eq(aiUsage.userId, userId), eq(aiUsage.month, month));

export function usedRequests(db: Reader, userId: string): number {
  return db.select({ requests: aiUsage.requests }).from(aiUsage).where(rowOf(userId, usageMonth())).get()?.requests ?? 0;
}

/** Counted before asking, so requests at the same time cannot pass the limit. Returns what takes it back */
export function countRequest({ db }: DbCtx, userId: string, monthlyLimit: number): () => void {
  const month = usageMonth();
  db.transaction((tx) => {
    if (usedRequests(tx, userId) >= monthlyLimit) {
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
