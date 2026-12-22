import type { FoodLanguageCode, FoodNames } from "@risu/shared/foods/foodData";
import type { FC } from "react";
import { Card, FieldError, Input, Label, TextField } from "@heroui/react";
import { foodLanguages } from "@risu/shared/foods/foodData";
import { useTranslation } from "react-i18next";
import { SpellingsField } from "./spellingsField";

interface NamesCardProps {
  names: Record<FoodLanguageCode, FoodNames>;
  /** The app language comes first */
  language: FoodLanguageCode;
  onChange: (language: FoodLanguageCode, names: FoodNames) => void;
  /** Shown at the name fields: no name at all, or another food has it */
  error?: string;
}

/** The names of a food in each language: name, plural and other spellings; one name is enough */
export const NamesCard: FC<NamesCardProps> = ({ names, language, onChange, error }) => {
  const { t } = useTranslation("foods");
  const languages = [language, ...foodLanguages.filter((code) => code !== language)];

  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("edit.names.title")}</p>
      <Card>
        <Card.Content className="flex flex-col gap-6">
          {languages.map((code) => {
            const own = names[code];
            const languageName = t(`edit.names.${code}`);
            const update = (patch: Partial<FoodNames>) => onChange(code, { ...own, ...patch });
            return (
              <fieldset key={code} className="flex flex-col gap-3">
                <legend className="section-label mb-2">{languageName}</legend>
                <TextField fullWidth maxLength={100} value={own.name} onChange={(name) => update({ name })} isInvalid={error !== undefined}>
                  <Label>
                    {t("edit.names.name")}{" "}
                    <span className="sr-only">{`(${languageName})`}</span>
                  </Label>
                  <Input />
                  <FieldError>{error}</FieldError>
                </TextField>
                <TextField fullWidth maxLength={100} value={own.plural} onChange={(plural) => update({ plural })}>
                  <Label>
                    {t("edit.names.plural")}{" "}
                    <span className="sr-only">{`(${languageName})`}</span>
                  </Label>
                  <Input placeholder={own.name} />
                </TextField>
                <SpellingsField languageName={languageName} spellings={own.spellings} onChange={(spellings) => update({ spellings })} />
              </fieldset>
            );
          })}
        </Card.Content>
      </Card>
    </section>
  );
};
