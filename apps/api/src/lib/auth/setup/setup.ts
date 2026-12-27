import type { setupSchema } from "@risu/shared/instance";
import type { z } from "zod";
import type { AppContext } from "../../../context";
import type { Db } from "../../../db/connection";
import type { AuthUser } from "../types";
import { maxDisplayNameLength } from "@risu/shared/user";
import { eq } from "drizzle-orm";
import { user } from "../../../db/schema";
import { CodedHttpException } from "../../http/errors";
import { realUserCount } from "../account/deletedUser";
import { runInSetupScope } from "./setupScope";

type FirstAdminInput = z.output<typeof setupSchema>;

export function needsSetup(db: Db): boolean {
  return realUserCount(db) === 0;
}

/** Check and create under one lock: concurrent requests make exactly one admin */
export function createSetup({ auth, db, config }: AppContext) {
  // One process owns the database, so a promise chain suffices
  let lock: Promise<unknown> = Promise.resolve();

  async function createFirstAdmin(input: FirstAdminInput) {
    if (!config.auth.password_login) {
      throw new CodedHttpException(403, "forbidden", "Password login is turned off");
    }
    if (!needsSetup(db)) {
      throw new CodedHttpException(409, "conflict", "The instance is already set up");
    }
    // Shown on public recipes, so prefer the username over part of the email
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
