import type { FC } from "react";
import { Card, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { AiImport } from "./aiImport";

interface JsonViewProps {
  value: string;
  onChange: (value: string) => void;
  /** Why the JSON could not be previewed; empty when it is fine. */
  error: string;
}

/** The recipe being edited as JSON text, with the AI import: paste an answer or load a file over it. */
export const JsonView: FC<JsonViewProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation("editor");
  return (
    <>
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
