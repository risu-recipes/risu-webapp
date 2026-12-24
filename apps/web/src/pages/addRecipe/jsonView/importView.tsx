import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { ChangeEvent, FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Braces, FileText } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { AiImport } from "./aiImport";
import { UrlImport } from "./urlImport";

interface ImportViewProps {
  /** Puts a recipe read from a web page into the form; false when it could not be used. */
  onImportUrl: (result: ImportedRecipeResult) => Promise<boolean>;
  /** Puts the text of a file or an AI answer into the form, or shows it with what is wrong */
  onImportText: (text: string) => void;
  /** Opens the JSON as text; empty, for an answer that has to be pasted by hand */
  onEditJson: (options?: { isEmpty: boolean }) => void;
}

/** The ways to import a recipe: the link of a web page first, then an AI chat, a file, or the JSON itself. */
export const ImportView: FC<ImportViewProps> = ({ onImportUrl, onImportText, onEditJson }) => {
  const { t } = useTranslation("editor");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const readFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So picking the same file again, after it was fixed, counts as a change
    event.target.value = "";
    if (file) void file.text().then(onImportText);
  };

  return (
    <>
      <UrlImport onImported={onImportUrl} />
      <Section label={t("json.otherWays")}>
        <AiImport onAnswer={onImportText} onPasteByHand={() => onEditJson({ isEmpty: true })} />
        <Card className="list-card mt-1">
          <ListBox aria-label={t("json.fileOrText")}>
            <SettingsRow id="file" icon={<FileText />} title={t("json.loadFile")} onPress={() => fileInputRef.current?.click()} />
            <SettingsRow id="json" icon={<Braces />} title={t("json.edit")} onPress={() => onEditJson()} />
          </ListBox>
        </Card>
        <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" aria-label={t("json.loadFile")} onChange={readFile} />
      </Section>
    </>
  );
};
