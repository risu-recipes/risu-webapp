import type { ImportProgress, ImportRunInput, ImportSummary } from "@risu/shared/import";
import type { ServiceCtx } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { ImportBundle, PictureSource } from "./bundle";
import { assertRoomFor } from "../../storage/freeSpace";

/** One import while it runs: what it reads and what it reports, handed from step to step */
export interface ImportRun {
  ctx: ServiceCtx;
  user: AuthUser;
  bundle: ImportBundle;
  /** The choices of the preview */
  options: ImportRunInput;
  /** Counted up as things are saved, for the page that shows how far it is */
  progress: ImportProgress;
  summary: ImportSummary;
  maxPictureBytes: number;
  /** Aborted when the server stops; what was saved until then stays */
  stopSignal: AbortSignal;
}

export function emptySummary(): ImportSummary {
  return {
    imported: { recipes: 0, pictures: 0, collections: 0, cooked: 0, ratings: 0, labels: 0, newCategories: 0, planEntries: 0, shoppingItems: 0 },
    skipped: { duplicates: [], recipes: 0, pictures: 0, categories: 0, labels: 0, savedRecipes: 0, savedCollections: 0, otherEntries: 0 },
  };
}

/**
 * Reads one picture of the file and saves it, and counts it; one that is unreadable or too large is left out. Ends the
 * import when the disk is nearly full: the space that is left is for the database.
 */
export async function savePicture({ ctx, maxPictureBytes, progress, summary }: ImportRun, read: PictureSource, save: (bytes: Uint8Array) => Promise<void>): Promise<void> {
  const bytes = await read().catch(() => null);
  if (bytes) {
    assertRoomFor(bytes.byteLength, ctx.config.storage.data_dir);
  }
  const isUsable = bytes !== null && bytes.byteLength > 0 && bytes.byteLength <= maxPictureBytes;
  const isSaved = isUsable && await save(bytes).then(() => true, () => false);
  if (isSaved) {
    summary.imported.pictures++;
  } else {
    summary.skipped.pictures++;
  }
  progress.pictures.done++;
}
