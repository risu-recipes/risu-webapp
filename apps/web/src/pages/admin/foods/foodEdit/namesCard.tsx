import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { FC } from "react";
import type { FoodNamesEditor } from "./useFoodNames";
import { Card, ListBox } from "@heroui/react";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../../components/settingsRow/settingsRow";
import { languageName } from "../../../../utils/languageName";
import { emptyNames, languageOrder, namesSummary } from "../utils/foodNamesForm";
import { NameFields } from "./nameFields";
import { NameSheet } from "./nameSheet";

interface NamesCardProps {
  editor: FoodNamesEditor;
  /** The app language comes first */
  language: FoodLanguageCode;
}

/**
 * The names of a food: a row per language that opens a sheet with its names. A new food has the fields of one
 * language open, as one name is all it needs.
 */
export const NamesCard: FC<NamesCardProps> = ({ editor, language }) => {
  const { t } = useTranslation("foods");
  const { names, errors, inlineLanguage, openLanguage } = editor;
  // Ordered as the page opened, so the rows stay where they are while the admin translates one after the other
  const [order] = useState(() => languageOrder(names, language, languageName).filter((code) => code !== inlineLanguage));

  const describe = (code: FoodLanguageCode) => {
    if (errors[code]) return errors[code].message;
    const own = names[code];
    if (!own) return t("edit.names.notTranslated");
    const { shown, more } = namesSummary(own);
    return more > 0 ? t("edit.names.more", { names: shown, count: more }) : shown;
  };

  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("edit.names.title")}</p>
      {inlineLanguage && (
        <Card>
          <Card.Content>
            <NameFields names={names[inlineLanguage] ?? emptyNames()} nameLabel={t("edit.names.nameIn", { language: languageName(inlineLanguage) })} error={errors[inlineLanguage]} onChange={(own) => editor.change(inlineLanguage, own)} />
          </Card.Content>
        </Card>
      )}
      <Card className="list-card">
        <ListBox aria-label={t("edit.names.title")}>
          {order.map((code) => (
            <SettingsRow key={code} id={code} title={languageName(code)} description={describe(code)} end={errors[code] && <CircleAlert className="text-danger size-5 shrink-0" aria-hidden />} onPress={() => editor.open(code)} />
          ))}
        </ListBox>
      </Card>
      {openLanguage && (
        <NameSheet key={openLanguage} languageName={languageName(openLanguage)} names={names[openLanguage]} error={errors[openLanguage]} onDone={(own) => editor.change(openLanguage, own)} onClose={editor.close} />
      )}
    </section>
  );
};
