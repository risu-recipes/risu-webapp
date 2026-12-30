import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { ChangeEvent, FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Braces, FileText } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { UrlImport } from "./urlImport";

interface ImportViewProps {
  /** False when unusable */
  onImportUrl: (result: ImportedRecipeResult) => Promise<boolean>;
  /** Puts the text into the form, or shows it with what is wrong */
  onImportText: (text: string) => void;
  /** Opens the JSON as text */
  onEditJson: () => void;
  /** AI makes a new recipe, so not while one is edited */
  canUseAi: boolean;
}

export const ImportView: FC<ImportViewProps> = ({ onImportUrl, onImportText, onEditJson, canUseAi }) => {
  const { t } = useTranslation("editor");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const readFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So re-picking the same file counts as a change
    event.target.value = "";
    if (file) void file.text().then(onImportText);
  };

  return (
    <>
      <UrlImport onImported={onImportUrl} canUseAi={canUseAi} />
      <Section label={t("json.otherWays")}>
        <Card className="list-card">
          <ListBox aria-label={t("json.fileOrText")}>
            <SettingsRow id="file" icon={<FileText />} title={t("json.loadFile")} onPress={() => fileInputRef.current?.click()} />
            <SettingsRow id="json" icon={<Braces />} title={t("json.edit")} onPress={onEditJson} />
          </ListBox>
        </Card>
        <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" aria-label={t("json.loadFile")} onChange={readFile} />
      </Section>
    </>
  );
};
