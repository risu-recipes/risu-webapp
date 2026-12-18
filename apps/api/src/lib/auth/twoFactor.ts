import type { AppContext } from "../../context";
import { and, eq, like } from "drizzle-orm";
import { twoFactor, user, verification } from "../../db/schema";

/**
 * Turns two-factor authentication off for an account without asking for a code or password: the
 * `reset-admin` command uses it for people who lost their authenticator and backup codes. Also forgets
 * the devices the user marked as trusted, so nothing of the old setup survives.
 */
export function disableTwoFactor(ctx: Pick<AppContext, "db">, userId: string): void {
  ctx.db.transaction((tx) => {
    tx.delete(twoFactor).where(eq(twoFactor.userId, userId)).run();
    tx.delete(verification).where(and(like(verification.identifier, "trust-device-%"), eq(verification.value, userId))).run();
    tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, userId)).run();
  });
}
