import type { CollectionMembership } from "@risu/shared/collection";
import type { FC } from "react";
import { Checkbox } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface CollectionChoiceProps {
  collection: CollectionMembership;
  onToggle: () => void;
}

export const CollectionChoice: FC<CollectionChoiceProps> = ({ collection, onToggle }) => {
  const { t } = useTranslation(["community", "common"]);
  return (
    <Checkbox className="checkbox--option" isSelected={collection.contains} onChange={onToggle}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title">{collection.name}</span>
          <span className="hint">
            {t("community:card.recipeCount", { count: collection.recipeCount })} · {t(`common:visibility.${collection.visibility}`)}
          </span>
        </span>
      </Checkbox.Content>
    </Checkbox>
  );
};
