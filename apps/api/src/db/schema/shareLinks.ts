import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

// Links are looked up by the token's SHA-256. The token itself is kept so its owner can copy the link
// again (it is cleared when the link is revoked); it is only ever shown to them. Opens are not counted,
// so there is no last-used time.
export const shareLinks = sqliteTable(
  "share_links",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    tokenHash: text("token_hash").notNull().unique(),
    token: text("token"),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("share_links_recipe_idx").on(table.recipeId), index("share_links_created_by_idx").on(table.createdBy)]
);

export type ShareLinkRow = typeof shareLinks.$inferSelect;
