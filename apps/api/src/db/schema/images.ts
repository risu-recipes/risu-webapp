import { centredPosition } from "@risu/shared/image";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const imageKinds = ["cover", "cover-thumb", "step", "avatar", "collection-cover", "collection-cover-thumb"] as const;
export const imageOwnerTypes = ["recipe", "user", "collection"] as const;
export type ImageOwnerType = (typeof imageOwnerTypes)[number];

// Metadata per stored image file. No foreign key on the owner, which is one of three kinds: the image service
// removes the files together with their owner.
export const images = sqliteTable(
  "images",
  {
    id: text("id").primaryKey(),
    ownerType: text("owner_type", { enum: imageOwnerTypes }).notNull(),
    ownerId: text("owner_id").notNull(),
    kind: text("kind", { enum: imageKinds }).notNull(),
    stepId: text("step_id"),
    /** Relative to the images folder; also the storage key */
    path: text("path").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** Covers only: which part shows where the picture is cropped, in percent (`PicturePosition`) */
    positionX: integer("position_x").notNull().default(centredPosition.x),
    positionY: integer("position_y").notNull().default(centredPosition.y),
    /** Cache-busting version in image URLs */
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("images_path_unique").on(table.path),
    index("images_owner_idx").on(table.ownerType, table.ownerId),
  ]
);
