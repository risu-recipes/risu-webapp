import type { ImportSummary as Summary } from "@risu/shared/import";
import type { FC, ReactNode } from "react";
import { Card } from "@heroui/react";
import { Check, CircleCheck, CircleMinus, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { andList } from "@/utils/lists";
import { titleList } from "./importTexts";

interface SummaryLine {
  key: string;
  text: string;
  icon: ReactNode;
}

const imported = <CircleCheck className="text-success" aria-hidden />;
const left = <CircleMinus aria-hidden />;
const warning = <TriangleAlert className="text-warning" aria-hidden />;

/** The lines of what was imported and what was left out and why; a count of zero has no line */
export function useSummaryLines(summary: Summary): { imported: SummaryLine[]; skipped: SummaryLine[] } {
  const { t } = useTranslation("settings");
  const { imported: done, skipped } = summary;
  const line = (key: string, count: number, text: string, icon: ReactNode) => (count > 0 ? [{ key, text, icon }] : []);
  const extras = [
    ...(done.labels > 0 ? [t("fileImport.doneLabels", { count: done.labels })] : []),
    ...(done.newCategories > 0 ? [t("fileImport.doneCategories", { count: done.newCategories })] : []),
  ];
  const history = [
    ...(done.cooked > 0 ? [t("fileImport.doneCooked", { count: done.cooked })] : []),
    ...(done.ratings > 0 ? [t("fileImport.doneRatings", { count: done.ratings })] : []),
  ];
  return {
    imported: [
      ...line("recipes", done.recipes, t("fileImport.doneRecipes", { count: done.recipes, pictures: t("fileImport.pictures", { count: done.pictures }) }), imported),
      ...line("collections", done.collections, t("fileImport.doneCollections", { count: done.collections }), imported),
      ...line("history", history.length, andList(history), imported),
      ...line("extras", extras.length, extras.join(", "), imported),
      ...line("plan", done.planEntries, t("fileImport.donePlan", { count: done.planEntries }), imported),
      ...line("shopping", done.shoppingItems, t("fileImport.doneShopping", { count: done.shoppingItems }), imported),
    ],
    skipped: [
      ...line("duplicates", skipped.duplicates.length, t("fileImport.skippedDuplicates", { count: skipped.duplicates.length, titles: titleList(t, skipped.duplicates) }), left),
      ...line("recipes", skipped.recipes, t("fileImport.skippedRecipes", { count: skipped.recipes }), warning),
      ...line("pictures", skipped.pictures, t("fileImport.skippedPictures", { count: skipped.pictures }), warning),
      ...line("categories", skipped.categories, t("fileImport.skippedCategories", { count: skipped.categories }), left),
      ...line("labels", skipped.labels, t("fileImport.skippedLabels", { count: skipped.labels }), left),
      ...line("saved", skipped.savedRecipes, t("fileImport.skippedSaved", { count: skipped.savedRecipes }), left),
      ...line("savedCollections", skipped.savedCollections, t("fileImport.skippedSavedCollections", { count: skipped.savedCollections }), left),
      ...line("other", skipped.otherEntries, t("fileImport.skippedOther", { count: skipped.otherEntries }), left),
    ],
  };
}

const LineList: FC<{ title: string; lines: SummaryLine[] }> = ({ title, lines }) => (
  <Section label={title}>
    <Card className="list-card">
      <ul>
        {lines.map((entry) => (
          <li key={entry.key} className="info-row py-2.5">
            {entry.icon}
            <span className="flex-1">{entry.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  </Section>
);

/** "39 recipes imported": what came in and what was left out, after the import is done. */
export const ImportSummary: FC<{ summary: Summary; fileName: string }> = ({ summary, fileName }) => {
  const { t } = useTranslation("settings");
  const lines = useSummaryLines(summary);
  return (
    <>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="status-icon" data-status="success">
          <Check className="size-7" aria-hidden />
        </span>
        <h2 className="section-title text-2xl">{t("fileImport.doneTitle", { count: summary.imported.recipes })}</h2>
        <p className="hint break-all">{t("fileImport.from", { name: fileName })}</p>
      </div>
      <LineList title={t("fileImport.imported")} lines={lines.imported.length > 0 ? lines.imported : [{ key: "none", text: t("fileImport.nothingImported"), icon: left }]} />
      {lines.skipped.length > 0 && <LineList title={t("fileImport.skipped")} lines={lines.skipped} />}
    </>
  );
};
