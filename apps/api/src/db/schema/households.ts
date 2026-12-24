import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

/** Who a meal plan, a shopping list or staples belong to (see lib/households/activeOwner.ts) */
export const ownerTypes = ["user", "household"] as const;
export type OwnerType = (typeof ownerTypes)[number];

// Members share a meal plan and a shopping list
export const households = sqliteTable("households", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  managerUserId: text("manager_user_id")
    .notNull()
    .references(() => user.id),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const householdMembers = sqliteTable(
  "household_members",
  {
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    // Unique: a user belongs to at most one household
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("household_members_household_idx").on(table.householdId)]
);

export const householdInvites = sqliteTable(
  "household_invites",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    // Only a hash of the token is stored, like instance invites
    tokenHash: text("token_hash").notNull(),
    // At most one of the two is set; neither means anyone with the link
    targetUserId: text("target_user_id").references(() => user.id, { onDelete: "cascade" }),
    targetEmail: text("target_email"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
    declinedAt: integer("declined_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("household_invites_token_hash_unique").on(table.tokenHash)]
);

export type HouseholdRow = typeof households.$inferSelect;
export type HouseholdInviteRow = typeof householdInvites.$inferSelect;
