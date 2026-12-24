import { CodedHttpException } from "../http/errors";

/**
 * Saves pictures of something that may be deleted while their files are written: the deletion then missed them, so
 * they go again and the answer is 404.
 */
export async function saveForOwner(save: () => Promise<void>, owner: { name: string; exists: () => boolean; removeImages: () => Promise<void> }): Promise<void> {
  await save();
  if (!owner.exists()) {
    await owner.removeImages();
    throw new CodedHttpException(404, "not_found", `${owner.name} not found`);
  }
}
