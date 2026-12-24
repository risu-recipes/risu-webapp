import type { Db } from "../../../db/connection";
import { and, eq, isNotNull } from "drizzle-orm";
import { account } from "../../../db/schema";

/** Whether the user has any way to sign in yet (a password or a linked provider) */
export function hasAccounts(db: Db, userId: string): boolean {
  return Boolean(db.select({ id: account.id }).from(account).where(eq(account.userId, userId)).get());
}

/** Whether the user can sign in with a password */
export function hasPassword(db: Db, userId: string): boolean {
  return Boolean(
    db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential"), isNotNull(account.password)))
      .get()
  );
}
