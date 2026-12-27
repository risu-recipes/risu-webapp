import type { preferencesSchema, profileSchema, PublicUser } from "@risu/shared/user";
import type { z } from "zod";
import type { DbCtx, ServiceCtx } from "../../context";
import type { AuthUser } from "../auth/types";
import { timeZoneName } from "@risu/shared/user";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { toPublicUser } from "../auth/account/publicUser";
import { publishTimezoneChanged } from "../households/households";
import { CodedHttpException } from "../http/errors";
import { isUsernameTaken } from "../users/usernames";

/** Returns the user as `GET /me` does */
function updateUser(ctx: DbCtx, user: AuthUser, patch: Partial<typeof userTable.$inferInsert>): PublicUser {
  const row = ctx.db.update(userTable).set(patch).where(eq(userTable.id, user.id)).returning().get();
  return toPublicUser({ ...user, ...row });
}

export function updatePreferences(ctx: ServiceCtx, user: AuthUser, patch: z.output<typeof preferencesSchema>): PublicUser {
  // One spelling per zone: the runtime accepts any case
  const timezone = typeof patch.timezone === "string" ? timeZoneName(patch.timezone) : patch.timezone;
  const updated = updateUser(ctx, user, timezone === undefined ? patch : { ...patch, timezone });
  if (patch.timezone !== undefined) {
    publishTimezoneChanged(ctx, user.id);
  }
  return updated;
}

function usernameTaken(): CodedHttpException {
  return new CodedHttpException(409, "username_taken", "This username is taken");
}

/** Old username links stop working (no redirects) */
export function updateProfile(ctx: DbCtx, user: AuthUser, patch: z.output<typeof profileSchema>): PublicUser {
  if (patch.username !== undefined && isUsernameTaken(ctx.db, patch.username, user.id)) {
    throw usernameTaken();
  }
  try {
    return updateUser(ctx, user, patch);
  } catch (error) {
    // Two people taking the same name at once: the unique index decides
    if (patch.username !== undefined && String(error).includes("user.username")) {
      throw usernameTaken();
    }
    throw error;
  }
}
