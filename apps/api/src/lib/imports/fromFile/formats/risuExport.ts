import type { ImportFormatModule } from "./importFormat";
import { exportJsonName } from "@risu/shared/export";
import { isRisuExport, readRisuExport } from "./risuExportData";

/** The zip of Settings, Export & import: `export.json` and the pictures it names by path */
export const risuExport: ImportFormatModule = {
  id: "risu-export",
  detect: async (file) => Boolean(file.zip?.has(exportJsonName)) && isRisuExport(await file.entryJson(exportJsonName)),
  read: async (file) => {
    const zip = file.zip!;
    return readRisuExport(await file.entryJson(exportJsonName), (path) => (zip.has(path) ? () => zip.read(path, file.limits.pictureBytes) : null));
  },
};
