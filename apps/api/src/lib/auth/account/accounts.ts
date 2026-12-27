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

export function otherActiveAdminExists(db: Reader, userId: string): boolean {
  const others = db
    .select()
    .from(userTable)
    .where(and(eq(userTable.role, "admin"), ne(userTable.id, userId)))
    .all();
  return others.some((row) => !isBanned(row));
}

/** Throws 409 `last_admin` */
export function assertNotLastAdmin(db: Reader, target: Target, what: string): void {
  if (isAdmin(target) && !otherActiveAdminExists(db, target.id)) {
    throw new CodedHttpException(409, "last_admin", `You cannot ${what} the last admin`);
  }
}

type CleanupStep = (ctx: AppContext, userId: string) => Promise<void>;

/** Data outside the auth tables; each step must be safe for a user with none */
const ownedDataSteps: CleanupStep[] = [
  async (ctx, userId) => {
    await ctx.images.remove({ kind: "avatar", userId });
  },
  removeRecipesOfUser,
  async (ctx, userId) => {
    anonymizeOwner(ctx.db, userId);
  },
  // Collection covers are removed here; savers' entries show "Deleted user"
  async (ctx, userId) => {
    await removeCollectionImagesOfUser(ctx, userId);
    anonymizeCollectionOwner(ctx.db, userId);
  },
  // Reports about the user close; those on remaining public recipes name "Deleted user"
  async (ctx, userId) => {
    settleReportsOfUser(ctx, userId);
  },
  // Household list and plan stay with the household
  async (ctx, userId) => {
    const owner = { ownerType: "user", ownerId: userId } as const;
    deleteShoppingListsOf(ctx.db, owner);
    deleteMealPlansOf(ctx.db, owner);
    deleteStaplesOf(ctx.db, owner);
  },
];

// Check and deletion are separated by awaits, so parallel removals could each still see the other admin
let adminChanges: Promise<unknown> = Promise.resolve();

export function oneAdminChangeAtATime<T>(change: () => Promise<T>): Promise<T> {
  const run = adminChanges.then(change);
  adminChanges = run.catch(() => {});
  return run;
}

/**
 * The only path for account deletion: keeps a last admin, hands over households, runs `ownedDataSteps`, then the
 * user row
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
  const goneInvites = openInviteIdsBy(db, userId);
  db.transaction((tx) => {
    if (householdId) {
      releaseRulesOf(tx, householdId, userId);
    }
    // Longest-standing member takes over; an empty household is removed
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
  ctx.communities.recipesChanged();
  // Members reload; a new manager gets the controls
  if (householdId && db.select({ id: households.id }).from(households).where(eq(households.id, householdId)).get()) {
    publishHouseholdChanged(ctx, householdId);
  }
}
