import type { ImportFormatModule } from "./importFormat";
import { warn } from "../bundle";
import { exportVersionOf, linkedPictureCount, readRisuExport } from "./risuExportData";

/** The JSON export of Risu before pictures were included (format version 1): its pictures are links to the old server */
export const risuExportV1: ImportFormatModule = {
  id: "risu-export-v1",
  detect: async (file) => !file.zip && exportVersionOf(await file.json()) === 1,
  read: async (file) => {
    const data = await file.json();
    const bundle = readRisuExport(data, () => null);
    warn(bundle, "pictures_not_included", linkedPictureCount(data));
    return bundle;
  },
};
