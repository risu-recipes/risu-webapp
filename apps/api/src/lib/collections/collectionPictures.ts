import type { PicturePosition } from "@risu/shared/image";
import type { ServiceCtx } from "../../context";
import { eq } from "drizzle-orm";
import { collections } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { processImage } from "../images/processImage";
import { saveForOwner } from "../images/saveForOwner";
import { findCollection, ownedCollection } from "./collectionAccess";
import { touchAndPublish } from "./collectionEvents";

/** The cover and its thumbnail, both made from the one upload */
const processed = (upload: Uint8Array) => Promise.all([processImage(upload, "collection-cover"), processImage(upload, "collection-cover-thumb")]);

async function store(ctx: ServiceCtx, collectionId: string, [cover, thumb]: Uint8Array[], position?: PicturePosition): Promise<void> {
  await ctx.images.save({ kind: "collection-cover", collectionId }, cover!, "image/webp", position);
  await ctx.images.save({ kind: "collection-cover-thumb", collectionId }, thumb!, "image/webp");
}

/** For the import: a collection it just made gets the cover of the file */
export async function saveCollectionCover(ctx: ServiceCtx, collectionId: string, upload: Uint8Array, position?: PicturePosition): Promise<void> {
  await store(ctx, collectionId, await processed(upload), position);
}

/** Stores the owner's own cover picture, which shows instead of the first recipe's picture */
export async function setCollectionCover(ctx: ServiceCtx, viewer: { id: string }, id: string, upload: Uint8Array): Promise<void> {
  ownedCollection(ctx, viewer, id);
  const pictures = await processed(upload);
  // The collection may have been deleted while the picture was being processed; saving then would leave orphans
  ownedCollection(ctx, viewer, id);
  await saveForOwner(() => store(ctx, id, pictures), {
    name: "Collection",
    exists: () => findCollection(ctx.db, id) !== undefined,
    removeImages: () => ctx.images.removeCollectionImages(id),
  });
  touchAndPublish(ctx, id);
}

/** Which part of the collection's own cover shows where it is cropped */
export function setCollectionCoverPosition(ctx: ServiceCtx, viewer: { id: string }, id: string, position: PicturePosition): void {
  ownedCollection(ctx, viewer, id);
  if (!ctx.images.setPosition({ kind: "collection-cover", collectionId: id }, position)) {
    throw new CodedHttpException(404, "not_found", "The collection has no cover of its own");
  }
  touchAndPublish(ctx, id);
}

/** Back to the automatic cover (its first recipe's picture); removing a cover it does not have changes nothing */
export async function removeCollectionCover(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<void> {
  ownedCollection(ctx, viewer, id);
  if (ctx.images.find({ kind: "collection-cover", collectionId: id }) === null) {
    return;
  }
  await ctx.images.removeCollectionImages(id);
  touchAndPublish(ctx, id);
}

/** Account deletion: the files of the user's collections, before the rows go with the account */
export async function removeCollectionImagesOfUser(ctx: ServiceCtx, userId: string): Promise<void> {
  for (const { id } of ctx.db.select({ id: collections.id }).from(collections).where(eq(collections.ownerId, userId)).all()) {
    await ctx.images.removeCollectionImages(id);
  }
}
