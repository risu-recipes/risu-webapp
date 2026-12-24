import type { PicturePosition } from "@risu/shared/image";
import type { Db } from "../../db/connection";
import type { ImageRef } from "../storage/keys";
import type { Storage } from "../storage/storage";
import { randomUUID } from "node:crypto";
import { centredPosition } from "@risu/shared/image";
import { and, eq } from "drizzle-orm";
import { images } from "../../db/schema/images";
import { collectionFolder, imageKey, imageOwner, imageStepId, recipeFolder } from "../storage/keys";

const positionColumns = ({ x, y }: PicturePosition) => ({ positionX: x, positionY: y });

export const positionOf = (row: { positionX: number; positionY: number }): PicturePosition => ({ x: row.positionX, y: row.positionY });

/** Keeps the files in storage and their rows in the images table in step */
export function createImageService(db: Db, storage: Storage) {
  return {
    /** Stores or replaces one image; the row's updated time changes with it. Without a `position` it is centred, whatever the one before was */
    async save(ref: ImageRef, bytes: Uint8Array, contentType: string, position: PicturePosition = centredPosition) {
      const path = imageKey(ref);
      await storage.put(path, bytes, contentType);
      const [row] = db
        .insert(images)
        .values({
          id: randomUUID(),
          ...imageOwner(ref),
          kind: ref.kind,
          stepId: imageStepId(ref),
          path,
          sizeBytes: bytes.byteLength,
          ...positionColumns(position),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: images.path,
          set: { sizeBytes: bytes.byteLength, ...positionColumns(position), updatedAt: new Date() },
        })
        .returning()
        .all();
      return row;
    },

    find(ref: ImageRef) {
      return db.select().from(images).where(eq(images.path, imageKey(ref))).get() ?? null;
    },

    /** Which part of the image shows where it is cropped; the file and its version stay. False when there is no such image */
    setPosition(ref: ImageRef, position: PicturePosition): boolean {
      return db.update(images).set(positionColumns(position)).where(eq(images.path, imageKey(ref))).returning({ id: images.id }).all().length > 0;
    },

    async remove(ref: ImageRef) {
      const path = imageKey(ref);
      await storage.delete(path);
      db.delete(images).where(eq(images.path, path)).run();
    },

    /** Copies the cover, thumbnail and step pictures into the folder of another recipe (editable copies); the files are independent afterwards */
    async copyRecipeImages(fromRecipeId: string, toRecipeId: string) {
      const rows = db.select().from(images).where(and(eq(images.ownerType, "recipe"), eq(images.ownerId, fromRecipeId))).all();
      for (const row of rows) {
        const object = await storage.get(row.path);
        if (!object) {
          continue;
        }
        const bytes = new Uint8Array(await new Response(object.body).arrayBuffer());
        const ref: ImageRef | null = row.kind === "step" ? (row.stepId ? { kind: "step", recipeId: toRecipeId, stepId: row.stepId } : null) : row.kind === "cover" || row.kind === "cover-thumb" ? { kind: row.kind, recipeId: toRecipeId } : null;
        if (!ref) {
          continue;
        }
        await this.save(ref, bytes, object.contentType, positionOf(row));
      }
    },

    /** Deletes the recipe's whole folder (cover, thumbnail, step pictures) and its rows */
    async removeRecipeImages(recipeId: string) {
      await storage.deletePrefix(recipeFolder(recipeId));
      db.delete(images).where(and(eq(images.ownerType, "recipe"), eq(images.ownerId, recipeId))).run();
    },

    /** Deletes the collection's cover picture and its thumbnail, with their rows */
    async removeCollectionImages(collectionId: string) {
      await storage.deletePrefix(collectionFolder(collectionId));
      db.delete(images).where(and(eq(images.ownerType, "collection"), eq(images.ownerId, collectionId))).run();
    },
  };
}

export type ImageService = ReturnType<typeof createImageService>;
