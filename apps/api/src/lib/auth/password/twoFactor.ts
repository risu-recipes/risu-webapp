import type { DbCtx } from "../../../context";
import { and, eq, like } from "drizzle-orm";
import { twoFactor, user, verification } from "../../../db/schema";

/** No password or code: for `reset-admin`. Also forgets trusted devices */
export function disableTwoFactor(ctx: DbCtx, userId: string): void {
  ctx.db.transaction((tx) => {
    tx.delete(twoFactor).where(eq(twoFactor.userId, userId)).run();
    tx.delete(verification).where(and(like(verification.identifier, "trust-device-%"), eq(verification.value, userId))).run();
    tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, userId)).run();
  });
}
