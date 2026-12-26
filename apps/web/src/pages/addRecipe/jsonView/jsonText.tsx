import type { FC } from "react";
import { Card, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface JsonTextProps {
  value: string;
  onChange: (value: string) => void;
  /** Why the JSON could not be previewed; empty when it is fine. */
  error: string;
}

/** The recipe being edited as JSON text, to change it or to paste another one over it. */
export const JsonText: FC<JsonTextProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation("editor");
  return (
    <Card>
      <Card.Content>
        <TextField value={value} onChange={onChange} isInvalid={!!error} autoFocus={value === "" || error !== ""}>
          <Label>{t("json.label")}</Label>
          <p className="hint">{t("json.hint")}</p>
          <TextArea rows={18} spellCheck={false} className="pointer-coarse:text-base font-mono text-sm" />
          <FieldError>{error}</FieldError>
        </TextField>
      </Card.Content>
    </Card>
  );
};
