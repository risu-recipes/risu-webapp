import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { FC } from "react";
import { Card, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { AiImport } from "./aiImport";
import { UrlImport } from "./urlImport";

interface JsonViewProps {
  value: string;
  onChange: (value: string) => void;
  /** Why the JSON could not be previewed; empty when it is fine. */
  error: string;
  /** Puts a recipe read from a web page into the form; false when it could not be used. */
  onImportUrl: (result: ImportedRecipeResult) => Promise<boolean>;
}

/** The recipe being edited as JSON text, with the ways to import one: a web page, an AI answer to paste or a file to load. */
export const JsonView: FC<JsonViewProps> = ({ value, onChange, error, onImportUrl }) => {
  const { t } = useTranslation("editor");
  return (
    <>
      <UrlImport onImported={onImportUrl} />
      <AiImport onLoad={onChange} />
      <Card>
        <Card.Content>
          <TextField value={value} onChange={onChange} isInvalid={!!error}>
            <Label>{t("json.label")}</Label>
            <p className="hint">{t("json.hint")}</p>
            <TextArea
              rows={12}
              spellCheck={false}
              className="font-mono text-sm"
            />
            <FieldError>{error}</FieldError>
          </TextField>
        </Card.Content>
      </Card>
    </>
  );
};
