import type { FC, KeyboardEvent } from "react";
import { Button, Input, Label, Tag, TagGroup, TextField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { withSpelling } from "../utils/foodForm";

interface SpellingsFieldProps {
  /** "English" or "German", so the two fields have different names */
  languageName: string;
  spellings: string[];
  onChange: (spellings: string[]) => void;
}

/** Other spellings of a name as tags, each removable, and a field that adds one (Enter or the button) */
export const SpellingsField: FC<SpellingsFieldProps> = ({ languageName, spellings, onChange }) => {
  const { t } = useTranslation("foods");
  const [text, setText] = useState("");
  const label = `${t("edit.names.spellings")} (${languageName})`;
  const add = () => {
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
        <TagGroup aria-label={label} onRemove={(keys) => onChange(spellings.filter((spelling) => !keys.has(spelling)))}>
          <TagGroup.List>
            {spellings.map((spelling) => (
              <Tag key={spelling} id={spelling} textValue={spelling}>{spelling}</Tag>
            ))}
          </TagGroup.List>
        </TagGroup>
      )}
      <div className="flex items-end gap-2">
        <TextField className="flex-1" value={text} onChange={setText} maxLength={100}>
          <Label className="sr-only">{`${t("edit.names.addSpelling")} (${languageName})`}</Label>
          <Input placeholder={t("edit.names.addSpelling")} onKeyDown={handleKey} />
        </TextField>
        <Button variant="secondary" isIconOnly aria-label={`${t("edit.names.add")} (${languageName})`} isDisabled={!text.trim()} onPress={add}>
          <Plus />
        </Button>
      </div>
    </div>
  );
};
