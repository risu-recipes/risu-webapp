import type { AppContext } from "../../context";
import { avatarUrlFor, isOwnAvatarUrl } from "@risu/shared/image";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { processImage } from "./processImage";

type Ctx = Pick<AppContext, "db" | "images">;

/** Stores the avatar and points the user's `image` at it; returns that URL */
export async function setAvatar(ctx: Ctx, userId: string, upload: Uint8Array): Promise<string> {
  const avatar = await processImage(upload, "avatar");
  const row = await ctx.images.save({ kind: "avatar", userId }, avatar, "image/webp");
  const image = avatarUrlFor(userId, row.updatedAt.getTime());
  ctx.db.update(userTable).set({ image }).where(eq(userTable.id, userId)).run();
  return image;
}

/** Removes the avatar; a picture from a login provider in `image` is left alone */
export async function removeAvatar(ctx: Ctx, userId: string): Promise<void> {
  await ctx.images.remove({ kind: "avatar", userId });
  const current = ctx.db.select({ image: userTable.image }).from(userTable).where(eq(userTable.id, userId)).get();
  if (isOwnAvatarUrl(current?.image)) {
    ctx.db.update(userTable).set({ image: null }).where(eq(userTable.id, userId)).run();
  }
}
