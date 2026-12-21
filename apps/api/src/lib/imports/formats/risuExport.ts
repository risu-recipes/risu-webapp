import type { ImportFormatModule } from "./importFormat";
import { exportJsonName } from "@risu/shared/export";
import { exportVersionOf, readRisuExport } from "./risuExportData";

/** The zip of Settings, Export & import: `export.json` (format version 2 or later) and the pictures it names by path */
export const risuExport: ImportFormatModule = {
  id: "risu-export",
  detect: async (file) => Boolean(file.zip?.has(exportJsonName)) && (exportVersionOf(await file.entryJson(exportJsonName)) ?? 0) >= 2,
  read: async (file) => {
    const zip = file.zip!;
    return readRisuExport(await file.entryJson(exportJsonName), (path) => (zip.has(path) ? () => zip.read(path, file.limits.pictureBytes) : null));
  },
};
