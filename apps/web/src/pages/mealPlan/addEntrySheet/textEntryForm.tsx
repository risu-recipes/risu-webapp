import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { maxEntryTitleLength } from "@risu/shared/mealPlan";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface TextEntryFormProps {
  isPending: boolean;
  onSubmit: (title: string) => void;
}

/** A meal that is not a recipe ("leftovers", "eating out"): one line of text. */
export const TextEntryForm: FC<TextEntryFormProps> = ({ isPending, onSubmit }) => {
  const { t } = useTranslation("mealPlan");
  const [text, setText] = useState("");

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) onSubmit(text.trim());
  };

  return (
    <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <TextField fullWidth autoFocus isRequired maxLength={maxEntryTitleLength} value={text} onChange={setText} validate={(value) => (value.trim() ? null : t("text.required"))}>
        <Label>{t("text.label")}</Label>
        <Input placeholder={t("text.placeholder")} />
        <FieldError />
      </TextField>
      <Button type="submit" variant="primary" isPending={isPending}>
        {t("text.add")}
      </Button>
    </Form>
  );
};
