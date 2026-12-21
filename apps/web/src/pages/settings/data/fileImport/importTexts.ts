import type { ImportPreview } from "@risu/shared/import";
import type { TFunction } from "i18next";
import { importFormats } from "@risu/shared/import";
import { currentLanguage } from "../../../../i18n/i18n";
import { formatBytes } from "../../../../utils/admin/formatBytes";
import { formatDate } from "../../../../utils/admin/formatDate";

type SettingsT = TFunction<"settings">;

const isKnownFormat = (id: string): id is (typeof importFormats)[number] => (importFormats as readonly string[]).includes(id);

/** The name of a format of the import; a format this app does not know yet (a newer server) is called "Recipes" */
export function formatName(t: SettingsT, id: string): string {
  return t(`fileImport.formats.${isKnownFormat(id) ? id : "other"}`);
}

/** "A, B and C" in the language of the app */
export function listOf(items: string[]): string {
  return new Intl.ListFormat(currentLanguage(), { type: "conjunction" }).format(items);
}

/** The file endings that tell a format apart, where its name alone does not */
const fileEndings: Partial<Record<string, string>> = {
  "risu-export": ".zip",
  "risu-export-v1": ".json",
  "schema-org": ".json, .html",
  "paprika": ".paprikarecipes",
};

/** The formats a server reads, as one list for a sentence: "Risu export (.zip), Mealie and Tandoor" */
export function formatList(t: SettingsT, ids: string[]): string {
  return listOf([...new Set(ids.map((id) => {
    const ending = isKnownFormat(id) ? fileEndings[id] : undefined;
    return ending ? `${formatName(t, id)} (${ending})` : formatName(t, id);
  }))]);
}

/** The first few titles, then how many more: "Pancakes, Soup and 3 more" */
export function titleList(t: SettingsT, titles: string[], shown = 3): string {
  if (titles.length <= shown) return listOf(titles);
  return t("fileImport.moreTitles", { titles: titles.slice(0, shown).join(", "), count: titles.length - shown });
}

/** The line under the file name: "Risu export of Mia, 21 Dec 2026 · 18 MB" */
export function sourceLine(t: SettingsT, preview: ImportPreview): string {
  const format = formatName(t, preview.format);
  const source = preview.source.name ? t("fileImport.sourceOf", { format, name: preview.source.name }) : format;
  const size = formatBytes(preview.sizeBytes);
  const date = preview.source.exportedAt && !Number.isNaN(Date.parse(preview.source.exportedAt)) ? formatDate(preview.source.exportedAt) : null;
  return date ? t("fileImport.sourceLine", { source, date, size }) : t("fileImport.sourceLineNoDate", { source, size });
}
