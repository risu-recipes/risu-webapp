import type { FoodContent } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { allergenContents, animalContents, sortContents } from "@risu/shared/foods/contents";
import { useTranslation } from "react-i18next";
import { contentName } from "@/utils/foods/contentText";
import { ChipGroup } from "../chipGroup/chipGroup";

const groups = { animals: animalContents, allergens: allergenContents } satisfies Record<string, readonly FoodContent[]>;

interface ContentChipsProps {
  value: readonly FoodContent[];
  onChange: (contents: FoodContent[]) => void;
  /** Left out of the choice; those among them that are chosen stay chosen */
  hidden?: readonly FoodContent[];
}

/** What foods can contain, from animals and the allergens; a group with nothing to choose is left out */
export const ContentChips: FC<ContentChipsProps> = ({ value, onChange, hidden = [] }) => {
  const { t } = useTranslation("common");
  return (["animals", "allergens"] as const).map((key) => {
    const shown = groups[key].filter((content) => !hidden.includes(content));
    if (shown.length === 0) return null;
    return (
      <ChipGroup
        key={key}
        label={t(`contentGroups.${key}`)}
        heading="section"
        value={[...value]}
        onChange={(ids) => onChange(sortContents([...value.filter((content) => !shown.includes(content)), ...shown.filter((content) => ids.includes(content))]))}
        options={shown.map((id) => ({ id, label: contentName(id) }))}
      />
    );
  });
};
