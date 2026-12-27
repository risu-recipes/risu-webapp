import { CodedHttpException } from "../http/errors";

/** If the owner was deleted while files were written, remove them again and answer 404 */
export async function saveForOwner(save: () => Promise<void>, owner: { name: string; exists: () => boolean; removeImages: () => Promise<void> }): Promise<void> {
  await save();
  if (!owner.exists()) {
    await owner.removeImages();
    throw new CodedHttpException(404, "not_found", `${owner.name} not found`);
  }
}
