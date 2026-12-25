import type { NotificationChannels, NotificationKind, NotificationPreferences, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { AuthUser } from "../auth/types";
import { adminNotificationKinds, defaultNotificationChannels, notificationKinds } from "@risu/shared/notification";
import { isAdmin } from "@risu/shared/user";
import { and, eq, inArray } from "drizzle-orm";
import { notificationPreferences, webhooks } from "../../db/schema";

/** The channels of each user for one kind; users without a stored choice get the defaults */
export function channelsFor(db: Db, userIds: string[], kind: NotificationKind): Map<string, NotificationChannels> {
  const rows = db.select().from(notificationPreferences).where(and(eq(notificationPreferences.kind, kind), inArray(notificationPreferences.userId, userIds))).all();
  const stored = new Map(rows.map((row) => [row.userId, { inApp: row.inApp, email: row.email }]));
  return new Map(userIds.map((id) => [id, stored.get(id) ?? defaultNotificationChannels]));
}

function kindsOf(user: Pick<AuthUser, "role">): NotificationKind[] {
  return notificationKinds.filter((kind) => isAdmin(user) || !(adminNotificationKinds as readonly string[]).includes(kind));
}

/** Paused webhooks only concern someone who has a webhook */
function hasWebhook(db: Db, userId: string): boolean {
  return db.select({ id: webhooks.id }).from(webhooks).where(eq(webhooks.userId, userId)).limit(1).get() !== undefined;
}

/**
 * The channels of every kind that applies to the user. The settings screen leaves out paused webhooks for someone
 * without a webhook and communities where they are switched off; `allKinds` keeps them (the data export carries every choice).
 */
export function getPreferences(ctx: ServiceCtx, user: Pick<AuthUser, "id" | "role">, { allKinds = false }: { allKinds?: boolean } = {}): NotificationPreferences {
  const kinds: NotificationPreferences["kinds"] = {};
  const isUsed: Partial<Record<NotificationKind, boolean>> = { webhook_paused: hasWebhook(ctx.db, user.id), community_joined: ctx.config.communities.enabled };
  const shown = kindsOf(user).filter((kind) => allKinds || isUsed[kind] !== false);
  for (const kind of shown) {
    kinds[kind] = channelsFor(ctx.db, [user.id], kind).get(user.id)!;
  }
  return { emailAvailable: ctx.mailer.enabled, kinds };
}

export function updatePreferences(ctx: ServiceCtx, user: Pick<AuthUser, "id" | "role">, patch: z.output<typeof notificationPreferencesPatchSchema>): NotificationPreferences {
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
