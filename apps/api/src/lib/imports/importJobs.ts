import type { ImportJob, ImportPreview, ImportProgress, ImportState, ImportSummary } from "@risu/shared/import";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

/** A preview that is not run is thrown away after this long, with its file */
export const importJobLifetimeMs = 60 * 60 * 1000;

export interface ImportJobRecord {
  id: string;
  ownerId: string;
  /** The folder of the job in `<data_dir>/imports`, holding the uploaded file */
  dir: string;
  file: string;
  /** The format module that recognized the file */
  formatId: string;
  createdAt: number;
  state: ImportState;
  preview: ImportPreview;
  progress: ImportProgress | null;
  summary: ImportSummary | null;
  /** Settles when a run ends; tests wait on it */
  finished: Promise<void> | null;
}

/**
 * The imports in progress. Nothing of it is in the database: the uploaded file lives in a folder of its own below
 * `<data_dir>/imports`, the preview and progress in memory. A restart forgets them, and the folder is emptied then.
 */
export function createImportJobs(dataDir: string) {
  const root = join(dataDir, "imports");
  const jobs = new Map<string, ImportJobRecord>();

  const removeFiles = (record: ImportJobRecord) => rmSync(record.dir, { recursive: true, force: true });

  return {
    root,
    /** Removes what an earlier run of the server left behind; called at startup */
    clearLeftovers(): void {
      rmSync(root, { recursive: true, force: true });
    },
    /** A new folder for an upload */
    newDir(id: string): string {
      const dir = join(root, id);
      mkdirSync(dir, { recursive: true });
      return dir;
    },
    add(record: ImportJobRecord): void {
      jobs.set(record.id, record);
    },
    get(id: string): ImportJobRecord | undefined {
      return jobs.get(id);
    },
    runningOf(ownerId: string): ImportJobRecord | undefined {
      return [...jobs.values()].find((record) => record.ownerId === ownerId && record.state === "running");
    },
    /** Forgets the user's previews that were never run: a new upload replaces them */
    dropReadyOf(ownerId: string): void {
      for (const record of jobs.values()) {
        if (record.ownerId === ownerId && record.state === "ready") {
          removeFiles(record);
          jobs.delete(record.id);
        }
      }
    },
    /** The uploaded file is no longer needed once a run ended; the summary stays until the job expires */
    removeFiles,
    /** Throws away jobs older than the lifetime that are not running, with their files */
    sweep(now = Date.now()): void {
      for (const record of jobs.values()) {
        if (record.state !== "running" && now - record.createdAt > importJobLifetimeMs) {
          removeFiles(record);
          jobs.delete(record.id);
        }
      }
    },
  };
}

export type ImportJobs = ReturnType<typeof createImportJobs>;

export function toImportJob(record: ImportJobRecord): ImportJob {
  return { id: record.id, state: record.state, preview: record.preview, progress: record.progress, summary: record.summary };
}
