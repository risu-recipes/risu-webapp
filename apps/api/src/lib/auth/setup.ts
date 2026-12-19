import type { AppContext } from "../../context";
import type { AuthUser } from "./types";
import { maxDisplayNameLength } from "@risu/shared/user";
import { count, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { user } from "../../db/schema";
import { isRealUser } from "./deletedUser";
import { runInSetupScope } from "./setupScope";

export interface FirstAdminInput {
  email: string;
  password: string;
  displayName?: string;
  username?: string;
}

export function needsSetup(db: AppContext["db"]): boolean {
  return (db.select({ value: count() }).from(user).where(isRealUser).get()?.value ?? 0) === 0;
}

/** Creating the first account: checks and creates under one lock, so concurrent requests make exactly one admin */
export function createSetup({ auth, db, config }: Pick<AppContext, "auth" | "db" | "config">) {
  // One process owns the database, so a promise chain is the lock
  let lock: Promise<unknown> = Promise.resolve();

  async function createFirstAdmin(input: FirstAdminInput) {
    if (!config.auth.password_login) {
      throw new HTTPException(403, { message: "Password login is turned off" });
    }
    if (!needsSetup(db)) {
      throw new HTTPException(409, { message: "The instance is already set up" });
    }
    // The name shows on every public recipe, so the chosen username comes before a part of the email address
    const name = input.displayName || input.username || input.email.split("@")[0].slice(0, maxDisplayNameLength);
    const result = await runInSetupScope(() =>
      auth.api.signUpEmail({
        body: { email: input.email, password: input.password, name, username: input.username },
        returnHeaders: true,
      })
    );
    const created = result.response.user as AuthUser;
    if (input.displayName) {
      db.update(user).set({ displayName: input.displayName }).where(eq(user.id, created.id)).run();
    }
    return { user: { ...created, displayName: input.displayName || created.displayName }, headers: result.headers };
  }

  return {
    needsSetup: () => needsSetup(db),
    createFirstAdmin(input: FirstAdminInput) {
      const run = lock.then(() => createFirstAdmin(input));
      lock = run.catch(() => {});
      return run;
    },
  };
}
