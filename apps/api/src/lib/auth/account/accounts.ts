import type { AppContext } from "../../../context";
import type { Reader } from "../../../db/connection";
import { isAdmin } from "@risu/shared/user";
import { and, eq, ne } from "drizzle-orm";
import { households, user as userTable } from "../../../db/schema";
import { removeCollectionImagesOfUser } from "../../collections/collectionPictures";
import { anonymizeCollectionOwner } from "../../collections/savedCollections";
import { deleteStaplesOf } from "../../foods/staples";
import { publishHouseholdChanged } from "../../households/householdEvents";
import { deleteEmptyHousehold, successorOf } from "../../households/households";
import { openInviteIdsBy } from "../../households/inviteRows";
import { householdIdOf } from "../../households/membership";
import { CodedHttpException } from "../../http/errors";
import { deleteMealPlansOf } from "../../mealPlan/plans";
import { releaseRulesOf } from "../../mealPlan/rules";
import { deleteHouseholdInviteNotifications } from "../../notifications/notifications";
import { removeRecipesOfUser } from "../../recipes/ownedRecipes";
import { anonymizeOwner } from "../../recipes/saved";
import { settleReportsOfUser } from "../../reports/reports";
import { deleteShoppingListsOf } from "../../shopping/activeList";
import { isBanned } from "../permissions";
import { deletedUserId } from "./deletedUser";

type Target = { id: string; role: string };

/** Whether an admin other than `userId` is left who is not banned */
export function otherActiveAdminExists(db: Reader, userId: string): boolean {
  const others = db
    .select()
    .from(userTable)
    .where(and(eq(userTable.role, "admin"), ne(userTable.id, userId)))
    .all();
  return others.some((row) => !isBanned(row));
}

/** Throws 409 `last_admin` when `target` is an admin and no other active admin would be left */
export function assertNotLastAdmin(db: Reader, target: Target, what: string): void {
  if (isAdmin(target) && !otherActiveAdminExists(db, target.id)) {
    throw new CodedHttpException(409, "last_admin", `You cannot ${what} the last admin`);
  }
}

type CleanupStep = (ctx: AppContext, userId: string) => Promise<void>;

/**
 * What a user owns outside the auth tables, cleaned up before the account goes. Each step must be safe to run
 * for a user who has none of it.
 */
const ownedDataSteps: CleanupStep[] = [
  async (ctx, userId) => {
    await ctx.images.remove({ kind: "avatar", userId });
  },
  removeRecipesOfUser,
  // Saved entries and copies of their recipes show "Deleted user" from now on
  async (ctx, userId) => {
    anonymizeOwner(ctx.db, userId);
  },
  // Their collections go with the account (curation, not content), their cover pictures here; entries of people who saved
  // them show "Deleted user"
  async (ctx, userId) => {
    await removeCollectionImagesOfUser(ctx, userId);
    anonymizeCollectionOwner(ctx.db, userId);
  },
  // Reports about the user close, those about their remaining public recipes name "Deleted user"
  async (ctx, userId) => {
    settleReportsOfUser(ctx, userId);
  },
  // The household's list and plan stay with the household; only the user's own go
  async (ctx, userId) => {
    const owner = { ownerType: "user", ownerId: userId } as const;
    deleteShoppingListsOf(ctx.db, owner);
    deleteMealPlansOf(ctx.db, owner);
    deleteStaplesOf(ctx.db, owner);
  },
];

// The last-admin check and the deletion are apart by awaits, so two deletions (or a deletion and a demotion or
// ban) running side by side could each still see the other admin; one at a time keeps the check true until the
// change is written
let adminChanges: Promise<unknown> = Promise.resolve();

/** Runs changes that may remove an admin (delete, demote, ban) one after the other */
export function oneAdminChangeAtATime<T>(change: () => Promise<T>): Promise<T> {
  const run = adminChanges.then(change);
  adminChanges = run.catch(() => {});
  return run;
}

/**
 * Removes an account with everything that hangs off it. The one place account deletion goes through
 * (self-service and admin): the last active admin cannot be deleted, a household passes to its
 * longest-standing member, owned data goes through `ownedDataSteps`, and Better Auth's tables
 * (sessions, logins, two-factor setup, invites the user created) follow with the user row.
 */
export function deleteAccount(ctx: AppContext, userId: string): Promise<void> {
  return oneAdminChangeAtATime(() => deleteNow(ctx, userId));
}

async function deleteNow(ctx: AppContext, userId: string): Promise<void> {
  const { db } = ctx;
  if (userId === deletedUserId) {
    throw new Error("The placeholder for deleted users cannot be deleted");
  }
  const target = db.select().from(userTable).where(eq(userTable.id, userId)).get();
  if (target) {
    assertNotLastAdmin(db, target, "delete");
  }
  for (const step of ownedDataSteps) {
    await step(ctx, userId);
  }
  const householdId = householdIdOf(db, userId);
  // Their invites go with the account
  const goneInvites = openInviteIdsBy(db, userId);
  db.transaction((tx) => {
    if (householdId) {
      releaseRulesOf(tx, householdId, userId);
    }
    // A household needs a manager: the longest-standing member takes over, an empty one goes away
    for (const household of tx.select().from(households).where(eq(households.managerUserId, userId)).all()) {
      const successor = successorOf(tx, household.id, userId);
      if (successor) {
        tx.update(households).set({ managerUserId: successor }).where(eq(households.id, household.id)).run();
      } else {
        deleteEmptyHousehold(tx, household.id);
      }
    }
  });
  const { internalAdapter } = await ctx.auth.$context;
  await internalAdapter.deleteUser(userId);
  deleteHouseholdInviteNotifications(ctx, goneInvites);
  ctx.live.hub.closeUser(userId);
  // Other servers show their name on the public recipes that stay
  ctx.communities.recipesChanged();
  // The others reload the member list, and a new manager gets the manager's controls
  if (householdId && db.select({ id: households.id }).from(households).where(eq(households.id, householdId)).get()) {
    publishHouseholdChanged(ctx, householdId);
  }
}
