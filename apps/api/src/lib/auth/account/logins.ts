import type { Db } from "../../../db/connection";
import { and, eq, isNotNull } from "drizzle-orm";
import { account } from "../../../db/schema";

/** Password or linked provider */
export function hasAccounts(db: Db, userId: string): boolean {
  return Boolean(db.select({ id: account.id }).from(account).where(eq(account.userId, userId)).get());
}

export function hasPassword(db: Db, userId: string): boolean {
  return Boolean(
    db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential"), isNotNull(account.password)))
      .get()
  );
}
