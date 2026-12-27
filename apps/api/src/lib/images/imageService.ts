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

export function createImageService(db: Db, storage: Storage) {
  return {
    /** Without `position` it is centred, not kept */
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

    /** File and version stay; false if no such image */
    setPosition(ref: ImageRef, position: PicturePosition): boolean {
      return db.update(images).set(positionColumns(position)).where(eq(images.path, imageKey(ref))).returning({ id: images.id }).all().length > 0;
    },

    async remove(ref: ImageRef) {
      const path = imageKey(ref);
      await storage.delete(path);
      db.delete(images).where(eq(images.path, path)).run();
    },

    /** Copies are independent afterwards */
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

    async removeRecipeImages(recipeId: string) {
      await storage.deletePrefix(recipeFolder(recipeId));
      db.delete(images).where(and(eq(images.ownerType, "recipe"), eq(images.ownerId, recipeId))).run();
    },

    async removeCollectionImages(collectionId: string) {
      await storage.deletePrefix(collectionFolder(collectionId));
      db.delete(images).where(and(eq(images.ownerType, "collection"), eq(images.ownerId, collectionId))).run();
    },
  };
}

export type ImageService = ReturnType<typeof createImageService>;
