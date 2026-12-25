import type { PeerRecipeEntry, SignedMemberList } from "@risu/shared/peer";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// A community this server is in. The member list is kept as the admin server signed it (lib/communities/memberList.ts):
// the members are read from it, never from a second copy that could differ
export const communities = sqliteTable("communities", {
  id: text("id").primaryKey(),
  list: text("list").notNull(),
  signature: text("signature").notNull(),
  // Lists that passed the admin role on, oldest first. A server that missed one could not check anything the new admin signs
  handovers: text("handovers", { mode: "json" }).$type<SignedMemberList[]>().notNull().default([]),
  // The keys of servers that were in it: they may still ask for the list, and nobody else outside may
  former: text("former", { mode: "json" }).$type<string[]>().notNull().default([]),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type CommunityRow = typeof communities.$inferSelect;

// Invites this server made as the admin of a community
export const communityInvites = sqliteTable(
  "community_invites",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    communityId: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    // Only a hash of the token is stored; the link is shown once, when the invite is created
    tokenHash: text("token_hash").notNull(),
    /** Who it is for, for the admin alone */
    label: text("label").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("community_invites_token_hash_unique").on(table.tokenHash), index("community_invites_community_idx").on(table.communityId)]
);

export type CommunityInviteRow = typeof communityInvites.$inferSelect;

// What this server knows about talking to another one, once per server however many communities they share
export const peers = sqliteTable("peers", {
  key: text("key").primaryKey(),
  /** What it calls itself now; null until its overview was read, then the member list has a name */
  name: text("name"),
  /** When its overview was last read */
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }),
  /** Since when it does not answer; null while it does */
  failingSince: integer("failing_since", { mode: "timestamp_ms" }),
  /** It speaks a version of the format this server cannot read */
  needsUpdate: integer("needs_update", { mode: "boolean" }).notNull().default(false),
});

export type PeerRow = typeof peers.$inferSelect;

// The list of the others' public recipes that Discover reads. Only what a list shows: the recipe itself and its pictures
// are asked for when somebody looks at them. The columns beside `entry` are what Discover filters and sorts by
export const peerRecipes = sqliteTable(
  "peer_recipes",
  {
    // The row number of its text in the search index (`peer_recipe_search`), so it must not change with a VACUUM
    id: integer("id").primaryKey(),
    peerKey: text("peer_key")
      .notNull()
      .references(() => peers.key, { onDelete: "cascade" }),
    recipeId: text("recipe_id").notNull(),
    version: text("version").notNull(),
    title: text("title").notNull(),
    language: text("language").notNull(),
    /** Seconds; 0 for unknown */
    totalTime: integer("total_time").notNull(),
    /** 0 without ratings */
    stars: real("stars").notNull(),
    ratingCount: integer("rating_count").notNull(),
    /** In lower case, to find the local category of the same name */
    categoryNames: text("category_names", { mode: "json" }).$type<string[]>().notNull(),
    /** The recipe it is a copy of, when that is one of another server; Discover shows the original instead */
    copyOfPeerKey: text("copy_of_peer_key"),
    copyOfRecipeId: text("copy_of_recipe_id"),
    entry: text("entry", { mode: "json" }).$type<PeerRecipeEntry>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [uniqueIndex("peer_recipes_peer_recipe_unique").on(table.peerKey, table.recipeId)]
);

export type PeerRecipeRow = typeof peerRecipes.$inferSelect;
