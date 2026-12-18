import type { NotificationChannels, NotificationKind, NotificationPreferences, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import type { z } from "zod";
import type { AppContext } from "../../context";
import type { AuthUser } from "../auth/types";
import { adminNotificationKinds, defaultNotificationChannels, notificationKinds } from "@risu/shared/notification";
import { and, eq, inArray } from "drizzle-orm";
import { notificationPreferences } from "../../db/schema";
import { isAdmin } from "../auth/permissions";

type Ctx = Pick<AppContext, "db" | "mailer">;

/** The channels of each user for one kind; users without a stored choice get the defaults */
export function channelsFor(db: Ctx["db"], userIds: string[], kind: NotificationKind): Map<string, NotificationChannels> {
  const rows = userIds.length === 0 ? [] : db.select().from(notificationPreferences).where(and(eq(notificationPreferences.kind, kind), inArray(notificationPreferences.userId, userIds))).all();
  const stored = new Map(rows.map((row) => [row.userId, { inApp: row.inApp, email: row.email }]));
  return new Map(userIds.map((id) => [id, stored.get(id) ?? defaultNotificationChannels]));
}

function kindsOf(user: Pick<AuthUser, "role">): NotificationKind[] {
  return notificationKinds.filter((kind) => isAdmin(user) || !(adminNotificationKinds as readonly string[]).includes(kind));
}

export function getPreferences(ctx: Ctx, user: Pick<AuthUser, "id" | "role">): NotificationPreferences {
  const kinds: NotificationPreferences["kinds"] = {};
  for (const kind of kindsOf(user)) {
    kinds[kind] = channelsFor(ctx.db, [user.id], kind).get(user.id)!;
  }
  return { emailAvailable: ctx.mailer.enabled, kinds };
}

export function updatePreferences(ctx: Ctx, user: Pick<AuthUser, "id" | "role">, patch: z.output<typeof notificationPreferencesPatchSchema>): NotificationPreferences {
  for (const [kind, change] of Object.entries(patch.kinds) as [NotificationKind, Partial<NotificationChannels>][]) {
    if (!kindsOf(user).includes(kind)) {
      continue;
    }
    const next = { ...channelsFor(ctx.db, [user.id], kind).get(user.id)!, ...Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined)) };
    ctx.db
      .insert(notificationPreferences)
      .values({ userId: user.id, kind, ...next })
      .onConflictDoUpdate({ target: [notificationPreferences.userId, notificationPreferences.kind], set: next })
      .run();
  }
  return getPreferences(ctx, user);
}
