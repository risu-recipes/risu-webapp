import type { ImportInfo, ImportJob, ImportPreview, ImportRunInput } from "@risu/shared/import";
import type { AppContext, DbCtx, ImportsCtx } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { ImportBundle } from "./bundle";
import type { ImportFormatModule } from "./formats/importFormat";
import type { ImportFile, ImportLimits } from "./importFile";
import type { ImportJobRecord } from "./importJobs";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { CodedHttpException } from "../../http/errors";
import { every } from "../../jobs/every";
import { ZipError } from "../../zip/zipReader";
import { BundleTooLargeError, pictureCount } from "./bundle";
import { importFormatModules } from "./formats/formats";
import { openImportFile } from "./importFile";
import { toImportJob } from "./importJobs";
import { ownTitles, titleKey } from "./ownTitles";
import { saveUpload } from "./saveUpload";
import { writeBundle } from "./writeBundle";

const megabyte = 1024 * 1024;

/** What one upload may unpack to and read, from the settings: pictures as large as an image upload, documents up to 64 MB */
export function importLimits(config: AppContext["config"]): ImportLimits {
  return {
    documentBytes: 64 * megabyte,
    pictureBytes: config.storage.max_upload_mb * megabyte,
    nestedZipBytes: 64 * megabyte,
    budget: { entries: 50_000, bytes: Math.max(2048, 4 * config.storage.max_import_mb) * megabyte },
  };
}

export function importInfo(config: AppContext["config"], modules: ImportFormatModule[] = importFormatModules): ImportInfo {
  return { maxSizeMb: config.storage.max_import_mb, formats: modules.map((module) => module.id) };
}

const busy = () => new CodedHttpException(409, "import_busy", "Another import is still running");
const unreadable = (message: string) => new CodedHttpException(422, "import_unreadable", message);

/** The format that recognizes the file; throws 415 `unsupported_import` when none does */
export async function detectFormat(file: ImportFile, modules: ImportFormatModule[] = importFormatModules): Promise<ImportFormatModule> {
  for (const module of modules) {
    if (await module.detect(file)) {
      return module;
    }
  }
  if (!file.zip && file.size > file.limits.documentBytes) {
    throw unreadable("The file is larger than the server reads as one document");
  }
  throw new CodedHttpException(415, "unsupported_import", "The file is none of the formats the import reads");
}

/** Opens the upload and reads it with its format; a damaged zip or a file with too much in it becomes 422 `import_unreadable` */
async function withFile<T>(path: string, name: string, limits: ImportLimits, use: (file: ImportFile) => Promise<T>): Promise<T> {
  let file: ImportFile | undefined;
  try {
    file = await openImportFile(path, name, limits);
    return await use(file);
  } catch (error) {
    if (error instanceof ZipError || error instanceof BundleTooLargeError) {
      throw unreadable(error.message);
    }
    throw error;
  } finally {
    file?.close();
  }
}

export function previewOf(ctx: DbCtx, user: AuthUser, base: Pick<ImportPreview, "id" | "fileName" | "sizeBytes" | "format">, bundle: ImportBundle): ImportPreview {
  const own = ownTitles(ctx, user.id);
  const known = bundle.recipes.filter((recipe) => own.has(titleKey(recipe.fields.title)));
  const duplicates = [...new Set(known.map((recipe) => recipe.fields.title))];
  const ratings = bundle.recipes.filter((recipe) => recipe.rating !== null).length;
  const shoppingItems = bundle.shoppingList ? bundle.shoppingList.manual.length + bundle.shoppingList.recipes.reduce((sum, group) => sum + group.items.length, 0) : 0;
  return {
    ...base,
    source: bundle.source,
    counts: {
      recipes: bundle.recipes.length,
      pictures: bundle.recipes.reduce((sum, recipe) => sum + pictureCount(recipe), 0) + bundle.collections.filter((collection) => collection.cover).length,
      collections: bundle.collections.length,
      cooked: bundle.cooked.length,
      ratings,
      planEntries: bundle.mealPlan?.entries.length ?? 0,
      shoppingItems,
    },
    duplicates,
    duplicateCount: known.length,
    offers: { collections: bundle.collections.length > 0, history: bundle.cooked.length > 0 || ratings > 0, planning: bundle.mealPlan !== null || bundle.shoppingList !== null },
    warnings: Object.entries(bundle.warnings).map(([code, count]) => ({ code: code as ImportPreview["warnings"][number]["code"], count: count ?? 0 })),
  };
}

function ownedJob(ctx: ImportsCtx, user: AuthUser, id: string): ImportJobRecord {
  const record = ctx.imports.get(id);
  // Someone else's import is answered like a missing one, so ids cannot be probed
  if (!record || record.ownerId !== user.id) {
    throw new CodedHttpException(404, "not_found", "Import not found");
  }
  return record;
}

/**
 * Takes the uploaded file (streamed to a folder of its own, never held in memory), recognizes its format and reads
 * what is in it. Nothing is saved yet: the answer is the preview, kept for an hour for `runImport`. It replaces an
 * earlier one that was not run; 409 `import_busy` while another upload of the user still arrives.
 */
export async function uploadImport(ctx: AppContext, user: AuthUser, request: Request, fileName: string, modules: ImportFormatModule[] = importFormatModules): Promise<ImportPreview> {
  const preview = await ctx.imports.takeUpload(user.id, () => previewUpload(ctx, user, request, fileName, modules));
  if (!preview) {
    throw busy();
  }
  return preview;
}

async function previewUpload(ctx: AppContext, user: AuthUser, request: Request, fileName: string, modules: ImportFormatModule[]): Promise<ImportPreview> {
  ctx.imports.sweep();
  ctx.imports.dropReadyOf(user.id);
  const id = randomUUID();
  const dir = ctx.imports.newDir(id);
  const file = join(dir, "upload");
  try {
    const sizeBytes = await saveUpload(request, file, ctx.config.storage.max_import_mb);
    const name = fileName.trim().slice(0, 200) || "upload";
    const { module, bundle } = await withFile(file, name, importLimits(ctx.config), async (opened) => {
      const found = await detectFormat(opened, modules);
      return { module: found, bundle: await found.read(opened) };
    });
    const preview = previewOf(ctx, user, { id, fileName: name, sizeBytes, format: module.id }, bundle);
    ctx.imports.add({ id, ownerId: user.id, dir, file, formatId: module.id, createdAt: Date.now(), state: "ready", preview, progress: null, summary: null, finished: null });
    return preview;
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

export function getImport(ctx: ImportsCtx, user: AuthUser, id: string): ImportJob {
  return toImportJob(ownedJob(ctx, user, id));
}

async function execute(ctx: AppContext, user: AuthUser, record: ImportJobRecord, options: ImportRunInput, modules: ImportFormatModule[]): Promise<void> {
  const started = Date.now();
  try {
    const module = modules.find((candidate) => candidate.id === record.formatId)!;
    const limits = importLimits(ctx.config);
    record.summary = await withFile(record.file, record.preview.fileName, limits, async (file) => writeBundle({ ctx, user, bundle: await module.read(file), options, progress: record.progress!, maxPictureBytes: limits.pictureBytes, stopSignal: ctx.imports.stopSignal }));
    record.state = "done";
    ctx.log.info("imports", "Import finished", { format: record.formatId, recipes: record.summary.imported.recipes, pictures: record.summary.imported.pictures, durationMs: Date.now() - started });
  } catch (error) {
    record.state = "failed";
    if (ctx.imports.stopSignal.aborted) {
      const { done, total } = record.progress!.recipes;
      ctx.log.warn("imports", "Import interrupted by a restart", { userId: user.id, format: record.formatId, recipes: done, of: total });
    } else {
      ctx.log.error("imports", "Import failed", { format: record.formatId, error });
    }
  } finally {
    ctx.imports.removeFiles(record);
    // A finished job stays an hour from now, so its summary can still be read
    record.createdAt = Date.now();
  }
}

/** Starts the import of a previewed file with the preview's choices; it runs on its own and `getImport` tells how far it got */
export function runImport(ctx: AppContext, user: AuthUser, id: string, options: ImportRunInput, modules: ImportFormatModule[] = importFormatModules): ImportJob {
  const record = ownedJob(ctx, user, id);
  if (ctx.imports.runningOf(user.id)) {
    throw busy();
  }
  if (record.state !== "ready") {
    throw new CodedHttpException(409, "conflict", "This import has already run");
  }
  record.state = "running";
  record.progress = { recipes: { done: 0, total: record.preview.counts.recipes }, pictures: { done: 0, total: record.preview.counts.pictures } };
  // Only what the file offers can be switched on
  const allowed: ImportRunInput = {
    ...options,
    collections: options.collections && record.preview.offers.collections,
    history: options.history && record.preview.offers.history,
    planning: options.planning && record.preview.offers.planning,
  };
  record.finished = execute(ctx, user, record, allowed, modules);
  return toImportJob(record);
}

/** Throws away previews nobody ran, and their files, every few minutes */
export function startImportCleanup(ctx: ImportsCtx, intervalMs = 10 * 60 * 1000): () => void {
  return every(ctx.log, { name: "Cleaning up import previews", area: "imports", intervalMs, run: () => ctx.imports.sweep() });
}
