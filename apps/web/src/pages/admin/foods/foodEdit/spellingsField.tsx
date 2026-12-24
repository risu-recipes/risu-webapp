import type { FC, KeyboardEvent } from "react";
import { Button, FieldError, Input, Label, Tag, TagGroup, TextField } from "@heroui/react";
import { maxFoodNameLength } from "@risu/shared/foods/foodApi";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { withSpelling } from "../utils/foodNamesForm";

interface SpellingsFieldProps {
  spellings: string[];
  /** One of them cannot be used */
  error?: string;
  onChange: (spellings: string[]) => void;
}

/** Other spellings of a name as tags, each removable, and a field that adds one (Enter, the button or leaving the field) */
export const SpellingsField: FC<SpellingsFieldProps> = ({ spellings, error, onChange }) => {
  const { t } = useTranslation("foods");
  const [text, setText] = useState("");
  const add = () => {
    if (!text.trim()) return;
    onChange(withSpelling(spellings, text));
    setText("");
  };
  const handleKey = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    // Enter adds the spelling instead of sending the form
    event.preventDefault();
    add();
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="field-label">{t("edit.names.spellings")}</span>
      {spellings.length > 0 && (
        <TagGroup aria-label={t("edit.names.spellings")} onRemove={(keys) => onChange(spellings.filter((spelling) => !keys.has(spelling)))}>
          <TagGroup.List>
            {spellings.map((spelling) => (
              <Tag key={spelling} id={spelling} textValue={spelling}>{spelling}</Tag>
            ))}
          </TagGroup.List>
        </TagGroup>
      )}
      <div className="flex items-end gap-2">
        <TextField className="min-w-0 flex-1" value={text} onChange={setText} maxLength={maxFoodNameLength} isInvalid={error !== undefined}>
          <Label className="sr-only">{t("edit.names.addSpelling")}</Label>
          <Input className="min-w-0" placeholder={t("edit.names.addSpelling")} onKeyDown={handleKey} onBlur={add} />
          <FieldError>{error}</FieldError>
        </TextField>
        <Button variant="secondary" isIconOnly aria-label={t("edit.names.add")} isDisabled={!text.trim()} onPress={add}>
          <Plus />
        </Button>
      </div>
    </div>
  );
};
