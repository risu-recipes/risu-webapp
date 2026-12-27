import type { ImportBundle } from "../bundle";
import type { ImportFile } from "../importFile";

/** `detect` must be cheap; register new modules in `formats.ts` */
export interface ImportFormatModule {
  /** Shown to the user through its name in the web app (`importFormats` in the shared package) */
  id: string;
  detect: (file: ImportFile) => Promise<boolean>;
  read: (file: ImportFile) => Promise<ImportBundle>;
}
