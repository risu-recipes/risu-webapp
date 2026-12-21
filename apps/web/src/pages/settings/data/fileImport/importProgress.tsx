import type { ImportProgress as Progress } from "@risu/shared/import";
import type { FC } from "react";
import { Card, ProgressBar } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface ProgressRowProps {
  label: string;
  done: number;
  total: number;
}

const ProgressRow: FC<ProgressRowProps> = ({ label, done, total }) => {
  const { t } = useTranslation("settings");
  return (
    <ProgressBar aria-label={label} value={total > 0 ? (done / total) * 100 : 100} size="sm" className="flex flex-col gap-1.5">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted">{t("fileImport.progressOf", { done, total })}</span>
      </div>
      <ProgressBar.Track>
        <ProgressBar.Fill />
      </ProgressBar.Track>
    </ProgressBar>
  );
};

/** How far the running import got: recipes, and pictures when the file has any. */
export const ImportProgress: FC<{ progress: Progress | null }> = ({ progress }) => {
  const { t } = useTranslation("settings");
  const recipes = progress?.recipes ?? { done: 0, total: 0 };
  const pictures = progress?.pictures ?? { done: 0, total: 0 };
  return (
    <Card className="gap-4" aria-live="polite">
      <h2 className="section-title">{t("fileImport.importing")}</h2>
      <ProgressRow label={t("fileImport.progressRecipes")} done={recipes.done} total={recipes.total} />
      {pictures.total > 0 && <ProgressRow label={t("fileImport.progressPictures")} done={pictures.done} total={pictures.total} />}
      <p className="hint">{t("fileImport.keepOpen")}</p>
    </Card>
  );
};
