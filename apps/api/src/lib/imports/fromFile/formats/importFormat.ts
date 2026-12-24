import type { ImportBundle } from "../bundle";
import type { ImportFile } from "../importFile";

/**
 * One kind of file the import reads. `detect` decides cheaply from the name, the extension and the content (which
 * entries a zip has, the start of a document); `read` turns the file into the common bundle. Register a new module
 * in `formats.ts`: nothing else needs to know about it.
 */
export interface ImportFormatModule {
  /** Shown to the user through its name in the web app (`importFormats` in the shared package) */
  id: string;
  detect: (file: ImportFile) => Promise<boolean>;
  read: (file: ImportFile) => Promise<ImportBundle>;
}
