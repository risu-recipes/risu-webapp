import type { ImportPreview, ImportRunInput } from "@risu/shared/import";
import type { FC, ReactNode } from "react";
import { Card, Chip, Description, Label, Switch } from "@heroui/react";
import { BookOpen, CalendarDays, History, Library, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Notice } from "../../../../components/notice/notice";
import { SegmentedControl } from "../../../../components/segmentedControl/segmentedControl";
import { titleList } from "./importTexts";

interface ImportChoicesProps {
  preview: ImportPreview;
  choices: ImportRunInput;
  onChange: (choices: ImportRunInput) => void;
  isDisabled?: boolean;
}

interface ChoiceRowProps {
  icon: ReactNode;
  title: string;
  description: string;
  isSelected: boolean;
  isDisabled?: boolean;
  onChange: (value: boolean) => void;
}

/** A row of the list with an icon, its text and a switch on the right */
const ChoiceRow: FC<ChoiceRowProps> = ({ icon, title, description, isSelected, isDisabled, onChange }) => (
  <div className="info-row">
    {icon}
    <Switch className="switch--row" isSelected={isSelected} isDisabled={isDisabled} onChange={onChange}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label className="row-title">{title}</Label>
      </Switch.Content>
      <Description>{description}</Description>
    </Switch>
  </div>
);

/**
 * What a file holds and what of it to import: recipes always, the rest by switch (only what the file has), what to
 * do with recipes the user already has, and that everything arrives private.
 */
export const ImportChoices: FC<ImportChoicesProps> = ({ preview, choices, onChange, isDisabled }) => {
  const { t } = useTranslation("settings");
  const { counts, offers } = preview;
  const set = (patch: Partial<ImportRunInput>) => onChange({ ...choices, ...patch });

  return (
    <>
      {preview.warnings.length > 0 && (
        <Notice status="warning">
          {preview.warnings.map((warning) => t(`fileImport.warnings.${warning.code}`, { count: warning.count })).join(" ")}
        </Notice>
      )}
      <section className="flex flex-col gap-2" aria-label={t("fileImport.whatToImport")}>
        <h2 className="section-label px-1">{t("fileImport.whatToImport")}</h2>
        <Card className="list-card">
          <div className="info-row">
            <BookOpen aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="row-title">{t("fileImport.recipes")}</span>
              <span className="hint">{t("fileImport.recipesText", { count: counts.recipes, pictures: t("fileImport.pictures", { count: counts.pictures }) })}</span>
            </div>
            <Chip size="sm">{t("fileImport.always")}</Chip>
          </div>
          {offers.collections && (
            <ChoiceRow
              icon={<Library aria-hidden />}
              title={t("fileImport.collections")}
              description={t("fileImport.collectionsText", { count: counts.collections })}
              isSelected={choices.collections}
              isDisabled={isDisabled}
              onChange={(collections) => set({ collections })}
            />
          )}
          {offers.history && (
            <ChoiceRow
              icon={<History aria-hidden />}
              title={t("fileImport.history")}
              description={t("fileImport.historyText", { cooked: t("fileImport.cooked", { count: counts.cooked }), ratings: t("fileImport.ratings", { count: counts.ratings }) })}
              isSelected={choices.history}
              isDisabled={isDisabled}
              onChange={(history) => set({ history })}
            />
          )}
          {offers.planning && (
            <ChoiceRow
              icon={<CalendarDays aria-hidden />}
              title={t("fileImport.planning")}
              description={t("fileImport.planningText")}
              isSelected={choices.planning}
              isDisabled={isDisabled}
              onChange={(planning) => set({ planning })}
            />
          )}
        </Card>
      </section>
      {preview.duplicates.length > 0 && (
        <section className="flex flex-col gap-2" aria-label={t("fileImport.alreadyHere")}>
          <h2 className="section-label px-1">{t("fileImport.alreadyHere")}</h2>
          <Card className="gap-3">
            <p>{t("fileImport.duplicatesText", { count: preview.duplicateCount, titles: titleList(t, preview.duplicates) })}</p>
            <SegmentedControl
              label={t("fileImport.alreadyHere")}
              options={[{ id: "skip", label: t("fileImport.skip") }, { id: "copy", label: t("fileImport.copy") }]}
              value={choices.duplicates}
              isDisabled={isDisabled}
              onChange={(duplicates) => set({ duplicates })}
            />
          </Card>
        </section>
      )}
      <Card className="flex-row items-start gap-3">
        <Lock className="text-muted size-5 shrink-0" aria-hidden />
        <p className="hint">{t("fileImport.private")}</p>
      </Card>
    </>
  );
};
