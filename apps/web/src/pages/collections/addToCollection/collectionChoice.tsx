import type { CollectionMembership } from "@risu/shared/collection";
import type { FC } from "react";
import { Checkbox } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface CollectionChoiceProps {
  collection: CollectionMembership;
  isDisabled: boolean;
  onToggle: () => void;
}

/** One collection of the sheet: ticked when it holds the recipe. */
export const CollectionChoice: FC<CollectionChoiceProps> = ({ collection, isDisabled, onToggle }) => {
  const { t } = useTranslation("community");
  return (
    <Checkbox className="checkbox--option" isSelected={collection.contains} isDisabled={isDisabled} onChange={onToggle}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title">{collection.name}</span>
          <span className="hint">
            {t("card.recipeCount", { count: collection.recipeCount })} · {t(collection.visibility === "public" ? "card.public" : "card.private")}
          </span>
        </span>
      </Checkbox.Content>
    </Checkbox>
  );
};
