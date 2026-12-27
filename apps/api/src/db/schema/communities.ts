import type { PeerRecipeEntry, SignedMemberList } from "@risu/shared/peer";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// Members are read from the admin-signed list (lib/communities/memberList.ts), never a second copy
export const communities = sqliteTable("communities", {
  id: text("id").primaryKey(),
  list: text("list").notNull(),
  signature: text("signature").notNull(),
  // Admin handovers, oldest first: without them a server that missed one cannot verify the new admin
  handovers: text("handovers", { mode: "json" }).$type<SignedMemberList[]>().notNull().default([]),
  // Former members' keys: only they may still ask for the list
  former: text("former", { mode: "json" }).$type<string[]>().notNull().default([]),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type CommunityRow = typeof communities.$inferSelect;

export const communityInvites = sqliteTable(
  "community_invites",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    communityId: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    // Only the hash is stored; the link is shown once, when the invite is created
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

// One row per server, however many communities are shared
export const peers = sqliteTable("peers", {
  key: text("key").primaryKey(),
  /** null until its overview is read; the member list name is used then */
  name: text("name"),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }),
  /** null while it answers */
  failingSince: integer("failing_since", { mode: "timestamp_ms" }),
  /** Speaks a format version this server cannot read */
  needsUpdate: integer("needs_update", { mode: "boolean" }).notNull().default(false),
});

export type PeerRow = typeof peers.$inferSelect;

// List data of others' public recipes for Discover; full recipe and pictures are fetched on view
export const peerRecipes = sqliteTable(
  "peer_recipes",
  {
    // rowid of `peer_recipe_search`, so VACUUM must not change it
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
    /** Lower case, to match local category names */
    categoryNames: text("category_names", { mode: "json" }).$type<string[]>().notNull(),
    /** Set for copies of another server's recipe; Discover shows the original */
    copyOfPeerKey: text("copy_of_peer_key"),
    copyOfRecipeId: text("copy_of_recipe_id"),
    entry: text("entry", { mode: "json" }).$type<PeerRecipeEntry>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [uniqueIndex("peer_recipes_peer_recipe_unique").on(table.peerKey, table.recipeId)]
);

export type PeerRecipeRow = typeof peerRecipes.$inferSelect;
