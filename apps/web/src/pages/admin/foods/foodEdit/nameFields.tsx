import type { FoodNames } from "@risu/shared/foods/foodData";
import type { FC } from "react";
import type { NameError } from "../utils/foodNamesForm";
import { FieldError, Input, Label, TextField } from "@heroui/react";
import { maxFoodNameLength } from "@risu/shared/foods/foodApi";
import { useTranslation } from "react-i18next";
import { SpellingsField } from "./spellingsField";

interface NameFieldsProps {
  names: FoodNames;
  onChange: (names: FoodNames) => void;
  /** Says the language where nothing else does ("Name in German") */
  nameLabel: string;
  error?: NameError;
}

/** The names of a food in one language: name, plural and other spellings */
export const NameFields: FC<NameFieldsProps> = ({ names, onChange, nameLabel, error }) => {
  const { t } = useTranslation("foods");
  const errorAt = (field: keyof FoodNames) => (error?.field === field ? error.message : undefined);

  return (
    <div className="flex flex-col gap-4">
      <TextField fullWidth maxLength={maxFoodNameLength} value={names.name} onChange={(name) => onChange({ ...names, name })} isInvalid={errorAt("name") !== undefined}>
        <Label>{nameLabel}</Label>
        <Input />
        <FieldError>{errorAt("name")}</FieldError>
      </TextField>
      <TextField fullWidth maxLength={maxFoodNameLength} value={names.plural} onChange={(plural) => onChange({ ...names, plural })} isInvalid={errorAt("plural") !== undefined}>
        <Label>{t("edit.names.plural")}</Label>
        <Input placeholder={names.name} />
        <FieldError>{errorAt("plural")}</FieldError>
      </TextField>
      <SpellingsField spellings={names.spellings} error={errorAt("spellings")} onChange={(spellings) => onChange({ ...names, spellings })} />
    </div>
  );
};
